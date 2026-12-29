//go:build !windows

package main

import "os/exec"

func configureHiddenProcess(_ *exec.Cmd) {}
