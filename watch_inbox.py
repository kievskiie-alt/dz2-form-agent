"""
Watch the local inbox file and print new submissions as they arrive.

Use this for the demo when AGENT_MODE=file:
- The web server appends each new submission to data/agent_inbox.jsonl
- This watcher detects the new line automatically (no "are there new ones?" polling by you)
- It prints the prompt so you can see the exact payload delivered to the agent

Optional: pass --command to forward each prompt to a real agent CLI automatically, e.g.
  python watch_inbox.py --command "opencode run"
  python watch_inbox.py --command "claude -p"
  python watch_inbox.py --command "codex exec"
"""

from __future__ import annotations

import argparse
import json
import subprocess
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_INBOX = BASE_DIR / "data" / "agent_inbox.jsonl"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inbox", default=str(DEFAULT_INBOX), help="Path to inbox jsonl file")
    parser.add_argument(
        "--command",
        default="",
        help='Optional agent command to run for each new submission, e.g. "opencode run"',
    )
    args = parser.parse_args()

    inbox = Path(args.inbox)
    inbox.parent.mkdir(parents=True, exist_ok=True)
    if not inbox.exists():
        inbox.touch()

    print(f"[watcher] watching: {inbox}")
    if args.command:
        print(f"[watcher] will run: {args.command} \"<prompt>\"")
    else:
        print("[watcher] print-only mode (no agent command configured)")
    print("[watcher] waiting for new submissions...\n")

    # Start at end of file so we only react to new submissions.
    offset = inbox.stat().st_size

    while True:
        try:
            size = inbox.stat().st_size
            if size < offset:
                # File was truncated/rotated.
                offset = 0
            if size > offset:
                with inbox.open("r", encoding="utf-8") as f:
                    f.seek(offset)
                    chunk = f.read()
                    offset = f.tell()
                for line in chunk.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    handle_line(line, args.command)
            time.sleep(1)
        except KeyboardInterrupt:
            print("\n[watcher] stopped")
            return
        except Exception as exc:
            print(f"[watcher] error: {exc}")
            time.sleep(2)


def handle_line(line: str, command: str) -> None:
    try:
        record = json.loads(line)
    except json.JSONDecodeError:
        print("[watcher] got non-json line:", line[:200])
        return

    sub = record.get("submission", {})
    prompt = record.get("prompt", "")
    print("=" * 72)
    print("NEW SUBMISSION RECEIVED")
    print(f"  id:       {sub.get('id')}")
    print(f"  time:     {sub.get('created_at')}")
    print(f"  name:     {sub.get('name')}")
    print(f"  email:    {sub.get('email')}")
    print(f"  telegram: {sub.get('telegram')}")
    print(f"  event:    {sub.get('event')}")
    print(f"  message:  {sub.get('message')}")
    print("-" * 72)
    print("PROMPT DELIVERED TO AGENT:")
    print(prompt)
    print("=" * 72)
    print()

    if command:
        print(f"[watcher] invoking agent: {command}")
        try:
            # Pass prompt as a single argument to the agent CLI.
            cmd = command.split() + [prompt]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
            if result.stdout:
                print("[agent stdout]")
                print(result.stdout.strip())
            if result.stderr:
                print("[agent stderr]")
                print(result.stderr.strip())
            print(f"[watcher] agent exit code: {result.returncode}\n")
        except Exception as exc:
            print(f"[watcher] failed to invoke agent: {exc}\n")


if __name__ == "__main__":
    main()
