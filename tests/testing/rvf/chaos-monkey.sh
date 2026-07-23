#!/bin/bash
# Chaos Monkey for Docker-based Longevity Testing
# Randomly kills and restarts worker containers to prove system resilience and crash recovery

CONTAINERS=("autark-worker-1" "autark-worker-2" "autark-worker-3")
MIN_WAIT=30
MAX_WAIT=120

echo "[ChaosMonkey] Starting continuous fault injection..."
echo "[ChaosMonkey] Target containers: ${CONTAINERS[*]}"

while true; do
  # Pick a random container
  RANDOM_INDEX=$((RANDOM % ${#CONTAINERS[@]}))
  TARGET=${CONTAINERS[$RANDOM_INDEX]}
  
  # Pick a random wait time
  WAIT_TIME=$((RANDOM % (MAX_WAIT - MIN_WAIT + 1) + MIN_WAIT))
  
  echo "[ChaosMonkey] Sleeping for ${WAIT_TIME}s before attacking..."
  sleep $WAIT_TIME
  
  # Inject fault
  echo "[ChaosMonkey] 💥 INJECTING FAULT: docker kill ${TARGET}"
  docker kill ${TARGET}
  
  # Wait for docker restart policy to bring it back
  echo "[ChaosMonkey] Waiting 10s for restart policy to recover container..."
  sleep 10
  
  # Verify recovery
  STATUS=$(docker inspect -f '{{.State.Status}}' ${TARGET} 2>/dev/null)
  if [ "$STATUS" == "running" ]; then
    echo "[ChaosMonkey] ✅ Recovery successful: ${TARGET} is running"
  else
    echo "[ChaosMonkey] ❌ Recovery failed: ${TARGET} status is ${STATUS}"
  fi
done
