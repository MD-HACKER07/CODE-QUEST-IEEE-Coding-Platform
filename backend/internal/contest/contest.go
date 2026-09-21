package contest

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// State mirrors the contest_state enum.
type State string

const (
	Draft     State = "DRAFT"
	Ready     State = "READY"
	Live      State = "LIVE"
	Paused    State = "PAUSED"
	Ended     State = "ENDED"
	Finalized State = "FINALIZED"
)

type Contest struct {
	ID        string     `json:"id"`
	Title     string     `json:"title"`
	StartTime *time.Time `json:"start_time"`
	EndTime   *time.Time `json:"end_time"`
	State     State      `json:"state"`
	Rules     string     `json:"rules"`
	Config    []byte     `json:"config"`
	PausedMS  int64      `json:"-"`
	PausedAt  *time.Time `json:"-"`
}

// Clock is the authoritative time snapshot sent to clients. The browser must
// never compute remaining time itself.
type Clock struct {
	State       State `json:"state"`
	ServerNow   int64 `json:"server_now_ms"`
	StartMS     int64 `json:"start_ms"`
	EndMS       int64 `json:"end_ms"`
	RemainingMS int64 `json:"remaining_ms"`
	Running     bool  `json:"running"`
}

type Service struct{ pool *pgxpool.Pool }

func New(pool *pgxpool.Pool) *Service { return &Service{pool: pool} }

func (s *Service) Get(ctx context.Context, id string) (*Contest, error) {
	c := &Contest{}
	err := s.pool.QueryRow(ctx, `
		SELECT id, title, start_time, end_time, state, rules, config, paused_ms, paused_at
		FROM contests WHERE id=$1`, id).
		Scan(&c.ID, &c.Title, &c.StartTime, &c.EndTime, &c.State, &c.Rules, &c.Config, &c.PausedMS, &c.PausedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return c, err
}

// ClockFor computes authoritative time, subtracting accumulated pause time and
// adding a participant-specific server-side time bonus (Time Boost power-up).
func (s *Service) ClockFor(ctx context.Context, c *Contest, timeBonusMS int64) Clock {
	now := time.Now().UTC()
	clk := Clock{State: c.State, ServerNow: now.UnixMilli()}
	if c.StartTime != nil {
		clk.StartMS = c.StartTime.UnixMilli()
	}
	if c.EndTime != nil {
		clk.EndMS = c.EndTime.UnixMilli() + timeBonusMS
	}

	// Effective elapsed pause (including an in-progress pause).
	pausedMS := c.PausedMS
	if c.State == Paused && c.PausedAt != nil {
		pausedMS += now.Sub(*c.PausedAt).Milliseconds()
	}

	clk.Running = c.State == Live
	if c.EndTime != nil {
		effectiveEnd := c.EndTime.UnixMilli() + timeBonusMS + pausedMS
		rem := effectiveEnd - now.UnixMilli()
		if rem < 0 {
			rem = 0
		}
		clk.RemainingMS = rem
	}
	return clk
}

// Transition enforces a minimal legal state machine.
func (s *Service) Transition(ctx context.Context, id string, to State) error {
	c, err := s.Get(ctx, id)
	if err != nil {
		return err
	}
	if !legal(c.State, to) {
		return ErrIllegalTransition
	}
	now := time.Now().UTC()

	switch {
	case c.State == Live && to == Paused:
		_, err = s.pool.Exec(ctx, `UPDATE contests SET state=$2, paused_at=$3 WHERE id=$1`, id, to, now)
	case c.State == Paused && to == Live:
		// Fold the just-finished pause window into paused_ms.
		add := int64(0)
		if c.PausedAt != nil {
			add = now.Sub(*c.PausedAt).Milliseconds()
		}
		_, err = s.pool.Exec(ctx,
			`UPDATE contests SET state=$2, paused_ms=paused_ms+$3, paused_at=NULL WHERE id=$1`,
			id, to, add)
	default:
		_, err = s.pool.Exec(ctx, `UPDATE contests SET state=$2 WHERE id=$1`, id, to)
	}
	return err
}

// IsSubmissionOpen reports whether the contest currently accepts submissions.
func (s *Service) IsSubmissionOpen(c *Contest) bool {
	if c.State != Live {
		return false
	}
	now := time.Now().UTC()
	if c.StartTime != nil && now.Before(*c.StartTime) {
		return false
	}
	if c.EndTime != nil {
		end := c.EndTime.Add(time.Duration(c.PausedMS) * time.Millisecond)
		if now.After(end) {
			return false
		}
	}
	return true
}

func legal(from, to State) bool {
	allowed := map[State][]State{
		Draft:     {Ready, Draft},
		Ready:     {Live, Draft},
		Live:      {Paused, Ended},
		Paused:    {Live, Ended},
		Ended:     {Finalized},
		Finalized: {},
	}
	for _, t := range allowed[from] {
		if t == to {
			return true
		}
	}
	return false
}

var (
	ErrNotFound          = errors.New("contest not found")
	ErrIllegalTransition = errors.New("illegal contest state transition")
)
