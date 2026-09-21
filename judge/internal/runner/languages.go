package runner

import "os"

// Language describes how a submission is materialised, compiled and executed
// inside its disposable sandbox container.
type Language struct {
	Name       string
	Image      string
	SourceFile string
	// CompileCmd is run once (empty for interpreted languages). If it fails the
	// verdict is COMPILATION_ERROR.
	CompileCmd []string
	// RunCmd reads the test input on stdin and writes the answer to stdout.
	RunCmd []string
}

func Languages() map[string]Language {
	return map[string]Language{
		"python": {
			Name:       "python",
			Image:      env("JUDGE_IMAGE_PYTHON", "codequest-sandbox-python:latest"),
			SourceFile: "main.py",
			CompileCmd: nil,
			RunCmd:     []string{"python3", "main.py"},
		},
		"cpp": {
			Name:       "cpp",
			Image:      env("JUDGE_IMAGE_CPP", "codequest-sandbox-cpp:latest"),
			SourceFile: "main.cpp",
			// -O2, static-ish; produce ./app
			CompileCmd: []string{"g++", "-O2", "-std=c++17", "-o", "app", "main.cpp"},
			RunCmd:     []string{"./app"},
		},
		"java": {
			Name:       "java",
			Image:      env("JUDGE_IMAGE_JAVA", "codequest-sandbox-java:latest"),
			SourceFile: "Main.java",
			CompileCmd: []string{"javac", "Main.java"},
			RunCmd:     []string{"java", "Main"},
		},
	}
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
