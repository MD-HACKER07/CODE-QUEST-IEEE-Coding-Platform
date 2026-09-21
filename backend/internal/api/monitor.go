package api

import (
	"net/http"
	"sync"
	"time"

	"codequest/backend/internal/auth"
	"codequest/backend/internal/httpx"

	"github.com/go-chi/chi/v5"
)

// Live camera monitoring — frames are held in memory ONLY and expire quickly.
// Nothing is written to disk or the database, so no video/images are stored.
// Admins pull the latest frame per participant to watch live.

type liveFrame struct {
	Data      string // data URL (image/jpeg;base64)
	Name      string
	ContestID string
	UpdatedAt time.Time
}

type liveMonitor struct {
	mu     sync.RWMutex
	frames map[string]liveFrame // key = userID
}

func newLiveMonitor() *liveMonitor {
	m := &liveMonitor{frames: make(map[string]liveFrame)}
	// Reap stale frames so memory stays bounded and "offline" users drop off.
	go func() {
		t := time.NewTicker(15 * time.Second)
		for range t.C {
			cutoff := time.Now().Add(-20 * time.Second)
			m.mu.Lock()
			for k, f := range m.frames {
				if f.UpdatedAt.Before(cutoff) {
					delete(m.frames, k)
				}
			}
			m.mu.Unlock()
		}
	}()
	return m
}

func (m *liveMonitor) put(userID, name, contestID, data string) {
	m.mu.Lock()
	m.frames[userID] = liveFrame{Data: data, Name: name, ContestID: contestID, UpdatedAt: time.Now()}
	m.mu.Unlock()
}

func (m *liveMonitor) get(userID string) (liveFrame, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	f, ok := m.frames[userID]
	return f, ok
}

func (m *liveMonitor) list(contestID string) []map[string]interface{} {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := []map[string]interface{}{}
	for uid, f := range m.frames {
		if f.ContestID != contestID {
			continue
		}
		out = append(out, map[string]interface{}{
			"user_id":    uid,
			"name":       f.Name,
			"updated_at": f.UpdatedAt.UnixMilli(),
		})
	}
	return out
}

// --- Participant: push latest camera frame ---

type frameReq struct {
	ContestID string `json:"contest_id"`
	Image     string `json:"image"` // data URL, capped in size below
}

func (s *Server) handlePushFrame(w http.ResponseWriter, r *http.Request) {
	c := auth.FromContext(r.Context())
	if c == nil {
		httpx.Error(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var req frameReq
	if err := httpx.Decode(r, &req); err != nil || req.Image == "" || req.ContestID == "" {
		httpx.Error(w, http.StatusBadRequest, "image and contest_id required")
		return
	}
	// Guard against oversized payloads (~200KB of base64 is plenty for a snapshot).
	if len(req.Image) > 400_000 {
		httpx.Error(w, http.StatusRequestEntityTooLarge, "frame too large")
		return
	}
	var name string
	_ = s.DB.QueryRow(r.Context(), `SELECT display_name FROM users WHERE id=$1`, c.UserID).Scan(&name)
	s.Live.put(c.UserID, name, req.ContestID, req.Image)
	httpx.JSON(w, http.StatusAccepted, map[string]string{"status": "ok"})
}

// --- Admin: list streaming participants + fetch a specific frame ---

func (s *Server) adminMonitorFrames(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	httpx.JSON(w, http.StatusOK, s.Live.list(id))
}

func (s *Server) adminMonitorFrame(w http.ResponseWriter, r *http.Request) {
	uid := chi.URLParam(r, "userId")
	f, ok := s.Live.get(uid)
	if !ok {
		httpx.Error(w, http.StatusNotFound, "no live frame")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]interface{}{
		"user_id": uid, "name": f.Name, "image": f.Data, "updated_at": f.UpdatedAt.UnixMilli(),
	})
}
