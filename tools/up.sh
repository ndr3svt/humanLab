curl -sI localhost:8123/ | head -1 | grep -q 200 || { cd /home/claude/tools; setsid nohup node serve.mjs /home/claude/site 8123 >/dev/null 2>&1 & sleep 1.2; }
