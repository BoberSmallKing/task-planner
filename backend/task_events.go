package main

import "sync"

type calendarEvent struct {
	Name string
	Data any
}

type taskEventHub struct {
	mu          sync.Mutex
	subscribers map[int64]map[chan calendarEvent]struct{}
}

func newTaskEventHub() *taskEventHub {
	return &taskEventHub{subscribers: make(map[int64]map[chan calendarEvent]struct{})}
}

func (hub *taskEventHub) subscribe(calendarID int64) (<-chan calendarEvent, func()) {
	events := make(chan calendarEvent, 32)
	hub.mu.Lock()
	if hub.subscribers[calendarID] == nil {
		hub.subscribers[calendarID] = make(map[chan calendarEvent]struct{})
	}
	hub.subscribers[calendarID][events] = struct{}{}
	hub.mu.Unlock()

	cancel := func() {
		hub.mu.Lock()
		delete(hub.subscribers[calendarID], events)
		if len(hub.subscribers[calendarID]) == 0 {
			delete(hub.subscribers, calendarID)
		}
		hub.mu.Unlock()
	}
	return events, cancel
}

func (hub *taskEventHub) publish(calendarID int64, event calendarEvent) {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	for subscriber := range hub.subscribers[calendarID] {
		select {
		case subscriber <- event:
		default:
			if event.Name != "tasks" {
				continue
			}
			// If a client is briefly slow, keep the newest state update available.
			select {
			case <-subscriber:
			default:
			}
			select {
			case subscriber <- event:
			default:
			}
		}
	}
}
