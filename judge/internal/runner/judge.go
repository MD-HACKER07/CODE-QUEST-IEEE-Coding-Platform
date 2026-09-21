package runner

import (
	"context"
	"os"
	"strings"
)

type Verdict string

const (
	Accepted         Verdict = "ACCEPTED"
	WrongAnswer      Verdict = "WRONG_ANSWER"
	TLE              Verdict = "TLE"
	MLE              Verdict = "MLE"
	RuntimeError     Verdict = "RUNTIME_ERROR"
	CompilationError Verdict = "COMPILATION_ERROR"
	SystemError      Verdict = "SYSTEM_ERROR"
)

type TestCase struct {
	Input          string
	ExpectedOutput string
}

type Result struct {
	Verdict     Verdict
	PassedTests int
	TotalTests  int
	RuntimeMS   int
	MemoryKB    int
	CompileLog  string
}

// Judge compiles (if needed) and runs the submission against all test cases.
// Returns on the first failing case (standard ICPC-style short-circuit) but
// reports how many passed.
func Judge(ctx context.Context, langKey, code string, tests []TestCase, lim Limits) Result {
	langs := Languages()
	lang, ok := langs[langKey]
	if !ok {
		return Result{Verdict: SystemError, TotalTests: len(tests)}
	}

	dir, err := writeSource(lang, code)
	if err != nil {
		return Result{Verdict: SystemError, TotalTests: len(tests)}
	}
	defer os.RemoveAll(dir)

	// Compile step.
	if len(lang.CompileCmd) > 0 {
		cRes := runContainer(ctx, lang.Image, dir, lim, "", lang.CompileCmd)
		if cRes.TimedOut {
			return Result{Verdict: CompilationError, TotalTests: len(tests),
				CompileLog: "compilation timed out"}
		}
		if cRes.ExitCode != 0 {
			log := cRes.Stderr
			if log == "" {
				log = cRes.Stdout
			}
			return Result{Verdict: CompilationError, TotalTests: len(tests), CompileLog: log}
		}
	}

	result := Result{Verdict: Accepted, TotalTests: len(tests)}
	for _, tc := range tests {
		rRes := runContainer(ctx, lang.Image, dir, lim, tc.Input, lang.RunCmd)
		if rRes.DurationMS > result.RuntimeMS {
			result.RuntimeMS = rRes.DurationMS
		}
		switch {
		case rRes.TimedOut:
			result.Verdict = TLE
			return result
		case rRes.OOM:
			result.Verdict = MLE
			return result
		case rRes.ExitCode != 0:
			result.Verdict = RuntimeError
			return result
		case !outputMatches(rRes.Stdout, tc.ExpectedOutput):
			result.Verdict = WrongAnswer
			return result
		}
		result.PassedTests++
	}
	return result
}

// outputMatches compares ignoring trailing whitespace per line and trailing
// blank lines — the standard tolerant comparison for judges.
func outputMatches(got, want string) bool {
	return normalize(got) == normalize(want)
}

func normalize(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	lines := strings.Split(s, "\n")
	for i := range lines {
		lines[i] = strings.TrimRight(lines[i], " \t")
	}
	// Drop trailing empty lines.
	for len(lines) > 0 && lines[len(lines)-1] == "" {
		lines = lines[:len(lines)-1]
	}
	return strings.Join(lines, "\n")
}
