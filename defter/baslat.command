#!/bin/zsh
# Çift tıkla: sunucu çalışmıyorsa başlatır, defteri tarayıcıda açar.
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
if ! curl -s -o /dev/null http://localhost:4321/api/defterler; then
  nohup node sunucu.js >> sunucu.log 2>&1 &
  sleep 1
fi
open http://localhost:4321/
