package main

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const telegramReminderLead = 10 * time.Minute

type telegramUpdate struct {
	UpdateID int64 `json:"update_id"`
	Message  *struct {
		Text string `json:"text"`
		Chat struct {
			ID   int64  `json:"id"`
			Type string `json:"type"`
		} `json:"chat"`
	} `json:"message"`
}

type telegramAPIResponse[T any] struct {
	OK          bool   `json:"ok"`
	Description string `json:"description"`
	Result      T      `json:"result"`
}

func telegramEndpoint(token, method string) string {
	return "https://api.telegram.org/bot" + token + "/" + method
}

func runTelegramBot(db *sql.DB, token string) {
	client := &http.Client{Timeout: 35 * time.Second}
	var offset int64
	log.Println("Telegram reminder bot is polling for updates")
	for {
		query := url.Values{"timeout": {"25"}}
		if offset > 0 {
			query.Set("offset", fmt.Sprint(offset))
		}
		requestURL := telegramEndpoint(token, "getUpdates") + "?" + query.Encode()
		request, err := http.NewRequestWithContext(context.Background(), http.MethodGet, requestURL, nil)
		if err != nil {
			log.Printf("Telegram getUpdates request: %v", err)
			time.Sleep(2 * time.Second)
			continue
		}
		response, err := client.Do(request)
		if err != nil {
			log.Printf("Telegram polling: %v", err)
			time.Sleep(2 * time.Second)
			continue
		}
		var result telegramAPIResponse[[]telegramUpdate]
		err = json.NewDecoder(response.Body).Decode(&result)
		response.Body.Close()
		if err != nil || !result.OK {
			if err != nil {
				log.Printf("Telegram response: %v", err)
			} else {
				log.Printf("Telegram getUpdates: %s", result.Description)
			}
			time.Sleep(3 * time.Second)
			continue
		}
		for _, update := range result.Result {
			if update.UpdateID >= offset {
				offset = update.UpdateID + 1
			}
			if update.Message != nil {
				handleTelegramMessage(db, client, token, update.Message.Chat.ID, update.Message.Chat.Type, update.Message.Text)
			}
		}
	}
}

func handleTelegramMessage(db *sql.DB, client *http.Client, token string, chatID int64, chatType, message string) {
	if chatType != "private" {
		return
	}
	fields := strings.Fields(message)
	if len(fields) == 0 {
		return
	}
	command := strings.SplitN(fields[0], "@", 2)[0]
	switch command {
	case "/start":
		if len(fields) < 2 {
			_ = sendTelegramMessage(client, token, chatID, "Чтобы подключить напоминания, нажмите «Подключить бота» в планнере и откройте ссылку подключения.")
			return
		}
		code := fields[1]
		tx, err := db.Begin()
		if err != nil {
			_ = sendTelegramMessage(client, token, chatID, "Не получилось подключить аккаунт. Попробуйте ещё раз.")
			return
		}
		var userID int64
		err = tx.QueryRow(`SELECT user_id FROM telegram_link_codes WHERE code=? AND expires_at>?`, code, time.Now().UTC().Format(time.RFC3339)).Scan(&userID)
		if err != nil {
			tx.Rollback()
			_ = sendTelegramMessage(client, token, chatID, "Код подключения не найден или истёк. Создайте новый код в планнере.")
			return
		}
		if _, err = tx.Exec(`DELETE FROM telegram_chats WHERE user_id=? OR chat_id=?`, userID, chatID); err != nil {
			tx.Rollback()
			_ = sendTelegramMessage(client, token, chatID, "Не получилось подключить аккаунт. Попробуйте создать новый код в планнере.")
			return
		}
		_, err = tx.Exec(`INSERT INTO telegram_chats(user_id,chat_id,linked_at) VALUES(?,?,?)`, userID, chatID, time.Now().UTC().Format(time.RFC3339))
		if err != nil {
			tx.Rollback()
			_ = sendTelegramMessage(client, token, chatID, "Не получилось подключить аккаунт. Попробуйте создать новый код в планнере.")
			return
		}
		if _, err = tx.Exec(`DELETE FROM telegram_link_codes WHERE code=?`, code); err != nil {
			tx.Rollback()
			_ = sendTelegramMessage(client, token, chatID, "Не получилось подключить аккаунт. Создайте новый код в планнере.")
			return
		}
		if err := tx.Commit(); err != nil {
			_ = sendTelegramMessage(client, token, chatID, "Не получилось подключить аккаунт. Попробуйте ещё раз.")
			return
		}
		_ = sendTelegramMessage(client, token, chatID, "Готово! Буду присылать напоминание за 10 минут до задачи.")
	case "/unlink":
		_, err := db.Exec(`DELETE FROM telegram_chats WHERE chat_id=?`, chatID)
		if err != nil {
			_ = sendTelegramMessage(client, token, chatID, "Не получилось отключить напоминания.")
			return
		}
		_ = sendTelegramMessage(client, token, chatID, "Напоминания отключены.")
	}
}

func sendTelegramMessage(client *http.Client, token string, chatID int64, text string) error {
	body, err := json.Marshal(map[string]any{"chat_id": chatID, "text": text})
	if err != nil {
		return err
	}
	request, err := http.NewRequest(http.MethodPost, telegramEndpoint(token, "sendMessage"), bytes.NewReader(body))
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/json")
	response, err := client.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	var result telegramAPIResponse[json.RawMessage]
	if err := json.NewDecoder(response.Body).Decode(&result); err != nil {
		return err
	}
	if !result.OK {
		return fmt.Errorf("Telegram sendMessage: %s", result.Description)
	}
	return nil
}

type taskReminder struct {
	taskID  int64
	userID  int64
	chatID  int64
	title   string
	startAt string
}

func runTaskReminderScheduler(db *sql.DB, token string) {
	sendTaskReminders(db, token)
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		sendTaskReminders(db, token)
	}
}

func sendTaskReminders(db *sql.DB, token string) {
	now := time.Now().UTC()
	start := now.Format(time.RFC3339)
	end := now.Add(telegramReminderLead).Format(time.RFC3339)
	rows, err := db.Query(`
		SELECT DISTINCT t.id,t.title,t.start_at,tc.user_id,tc.chat_id
		FROM tasks t
		JOIN telegram_chats tc ON (
			tc.user_id=t.calendar_id OR EXISTS (
				SELECT 1 FROM calendar_members cm
				WHERE cm.owner_id=t.calendar_id AND cm.member_id=tc.user_id AND cm.status='accepted'
			)
		)
		LEFT JOIN task_reminder_deliveries rd
			ON rd.task_id=t.id AND rd.user_id=tc.user_id AND rd.scheduled_start=t.start_at
		WHERE t.done=0 AND t.start_at>? AND t.start_at<=? AND rd.task_id IS NULL
		ORDER BY t.start_at`, start, end)
	if err != nil {
		log.Printf("Load task reminders: %v", err)
		return
	}
	reminders := make([]taskReminder, 0)
	for rows.Next() {
		var reminder taskReminder
		if err := rows.Scan(&reminder.taskID, &reminder.title, &reminder.startAt, &reminder.userID, &reminder.chatID); err != nil {
			rows.Close()
			log.Printf("Read task reminder: %v", err)
			return
		}
		reminders = append(reminders, reminder)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		log.Printf("Read task reminders: %v", err)
		return
	}
	rows.Close()

	client := &http.Client{Timeout: 10 * time.Second}
	for _, reminder := range reminders {
		startAt, err := time.Parse(time.RFC3339, reminder.startAt)
		if err != nil {
			log.Printf("Parse task reminder time: %v", err)
			continue
		}
		message := fmt.Sprintf("⏰ Скоро задача: %s\nНачало: %s", reminder.title, startAt.Local().Format("15:04, 2 Jan"))
		if err := sendTelegramMessage(client, token, reminder.chatID, message); err != nil {
			log.Printf("Send task reminder %d: %v", reminder.taskID, err)
			continue
		}
		_, err = db.Exec(`INSERT OR IGNORE INTO task_reminder_deliveries(task_id,user_id,scheduled_start,sent_at) VALUES(?,?,?,?)`, reminder.taskID, reminder.userID, reminder.startAt, now.Format(time.RFC3339))
		if err != nil {
			log.Printf("Store task reminder %d: %v", reminder.taskID, err)
		}
	}
}
