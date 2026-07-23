#!/bin/bash
# testnet-supervisor.sh
# Runs the node process in a loop. If it crashes, it restarts.
# We use this to prove queue leases work and state survives SIGKILL.

cd "$(dirname "$0")/.."

echo "Starting RVF Testnet Supervisor..."

export RVF_MODE=true

while true; do
  npx ts-node src/testing/rvf/rvf-runner.ts
  EXIT_CODE=$?
  
  if [ $EXIT_CODE -eq 0 ]; then
    echo "RVF completed successfully."
    break
  else
    echo "Process crashed (Exit $EXIT_CODE). RVF supervisor restarting in 1s..."
    sleep 1
  fi
done
