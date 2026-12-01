# Тихий план

Минималистичный MVP планнера задач. Backend построен на Go + Gin и SQLite, frontend — на React + Vite.

## Запуск

В первом терминале:

```sh
cd backend
go mod tidy
go run .
```

Перед первым запуском создайте `backend/.env` на основе `.env.example` и задайте уникальный `AUTH_SECRET` длиной не менее 32 символов. Приложение использует его для подписи access и refresh JWT. Не публикуйте `.env` и не добавляйте его в Git.

Сервер API доступен на `http://localhost:8080`, база `planner.db` создаётся автоматически. Во втором терминале:

```sh
cd frontend
npm install
npm run dev
```

