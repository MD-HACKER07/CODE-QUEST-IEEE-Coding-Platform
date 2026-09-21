package game

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
)

var ErrNoPowerup = errors.New("power-up not owned or already used")

type PowerUp struct {
	ID       string          `json:"id"`
	Name     string          `json:"name"`
	Effect   string          `json:"effect"`
	Config   json.RawMessage `json:"config"`
	Quantity int             `json:"quantity"`
	Used     int             `json:"used_count"`
}

func (s *Service) ListPowerUps(ctx context.Context, userID, contestID string) ([]PowerUp, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT p.id, p.name, p.effect, p.config,
		       COALESCE(up.quantity,0), COALESCE(up.used_count,0)
		FROM powerups p
		LEFT JOIN user_powerups up
		       ON up.powerup_id=p.id AND up.user_id=$1 AND up.contest_id=$2`,
		userID, contestID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []PowerUp
	for rows.Next() {
		var p PowerUp
		if err := rows.Scan(&p.ID, &p.Name, &p.Effect, &p.Config, &p.Quantity, &p.Used); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, nil
}

// UsePowerUp applies a power-up server-side. Time Boost mutates the
// participant's server-side time bonus; it is never applied on the client.
func (s *Service) UsePowerUp(ctx context.Context, userID, contestID, powerupID, problemID string) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var effect string
	var config []byte
	var qty, used int
	err = tx.QueryRow(ctx, `
		SELECT p.effect, p.config, COALESCE(up.quantity,0), COALESCE(up.used_count,0)
		FROM powerups p
		LEFT JOIN user_powerups up ON up.powerup_id=p.id AND up.user_id=$1 AND up.contest_id=$2
		WHERE p.id=$3 FOR UPDATE`, userID, contestID, powerupID).
		Scan(&effect, &config, &qty, &used)
	if err == pgx.ErrNoRows {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if qty-used <= 0 {
		return ErrNoPowerup
	}

	// Consume one unit.
	if _, err := tx.Exec(ctx, `
		UPDATE user_powerups SET used_count=used_count+1
		WHERE user_id=$1 AND powerup_id=$2 AND contest_id=$3`,
		userID, powerupID, contestID); err != nil {
		return err
	}

	switch effect {
	case "time_boost":
		var cfg struct {
			ExtraMS int64 `json:"extra_ms"`
		}
		_ = json.Unmarshal(config, &cfg)
		if cfg.ExtraMS == 0 {
			cfg.ExtraMS = 5 * 60 * 1000 // default 5 min
		}
		if _, err := tx.Exec(ctx,
			`UPDATE contest_participants SET time_bonus_ms=time_bonus_ms+$3
			 WHERE user_id=$1 AND contest_id=$2`, userID, contestID, cfg.ExtraMS); err != nil {
			return err
		}
	case "retry_shield", "double_down", "extra_hint":
		// Arm the effect for a specific problem; consumed at judge/scoring time.
		if _, err := tx.Exec(ctx,
			`INSERT INTO powerup_uses (user_id, powerup_id, problem_id, consumed)
			 VALUES ($1,$2,$3,FALSE)`, userID, powerupID, nullable(problemID)); err != nil {
			return err
		}
	}

	// Audit.
	_, _ = tx.Exec(ctx,
		`INSERT INTO audit_logs (actor, action, target, metadata)
		 VALUES ($1,'powerup_use',$2, jsonb_build_object('effect',$3::text))`,
		userID, powerupID, effect)

	return tx.Commit(ctx)
}

func nullable(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}
