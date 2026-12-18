#!/usr/bin/env bash
# End-to-end API test for the Study Planner. Server must be running.
#   BASE_URL=http://localhost:4002 bash backend/tests/smoke-test.sh
set -uo pipefail
BASE="${BASE_URL:-http://localhost:4002}"
JAR="$(mktemp)"; TMP="$(mktemp)"
EMAIL="sp_$(date +%s)_$RANDOM@example.com"
PASS=0; FAIL=0

check() {
  if [ "$2" = "$3" ]; then printf '  \033[32mPASS\033[0m %-48s (%s)\n' "$1" "$3"; PASS=$((PASS+1));
  else printf '  \033[31mFAIL\033[0m %-48s expected %s got %s\n' "$1" "$2" "$3"; FAIL=$((FAIL+1)); head -c 400 "$TMP"; echo; fi
}
contains() {
  if grep -q "$2" "$TMP"; then printf '  \033[32mPASS\033[0m %-48s\n' "$1"; PASS=$((PASS+1));
  else printf '  \033[31mFAIL\033[0m %-48s (missing %s)\n' "$1" "$2"; FAIL=$((FAIL+1)); head -c 400 "$TMP"; echo; fi
}
req() { curl -s -o "$TMP" -w '%{http_code}' -b "$JAR" -c "$JAR" -H 'Content-Type: application/json' "$@"; }
# Reads the id of the single top-level object in the response (robust against
# nested populated refs that also carry an "id").
id_of() { node -e 'const o=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const v=o[Object.keys(o)[0]];process.stdout.write((v&&v.id)||"")' "$TMP"; }

echo "Study Planner API smoke test -> $BASE"
echo "— health & auth"
check "GET /api/health" 200 "$(req "$BASE/api/health")"; contains "db connected" '"db":"connected"'
check "GET /api/subjects (anonymous)" 401 "$(req "$BASE/api/subjects")"
check "POST register (weak password)" 422 "$(req -X POST "$BASE/api/auth/register" -d "{\"name\":\"T\",\"email\":\"$EMAIL\",\"password\":\"123\"}")"
check "POST register" 201 "$(req -X POST "$BASE/api/auth/register" -d "{\"name\":\"Test Student\",\"email\":\"$EMAIL\",\"password\":\"secret12345\",\"institution\":\"Test Uni\"}")"
check "GET me" 200 "$(req "$BASE/api/auth/me")"

echo "— subjects"
check "POST subject" 201 "$(req -X POST "$BASE/api/subjects" -d '{"name":"Physics","code":"PHY101","colour":"#0891b2","weeklyTargetMinutes":240}')"
SUBJECT=$(id_of)
check "POST duplicate subject" 409 "$(req -X POST "$BASE/api/subjects" -d '{"name":"Physics"}')"
check "POST subject (bad colour)" 422 "$(req -X POST "$BASE/api/subjects" -d '{"name":"Art","colour":"blue"}')"
check "GET subjects" 200 "$(req "$BASE/api/subjects")"; contains "subject listed" 'PHY101'
check "PATCH subject" 200 "$(req -X PATCH "$BASE/api/subjects/$SUBJECT" -d '{"teacher":"Dr. Nkrumah"}')"; contains "teacher saved" 'Nkrumah'

echo "— tasks"
DUE="$(date -d '+2 days' +%Y-%m-%dT17:00:00 2>/dev/null || date -v+2d +%Y-%m-%dT17:00:00)"
check "POST task (no title)" 422 "$(req -X POST "$BASE/api/tasks" -d '{"title":""}')"
check "POST task" 201 "$(req -X POST "$BASE/api/tasks" -d "{\"title\":\"Problem set 3\",\"subject\":\"$SUBJECT\",\"kind\":\"assignment\",\"priority\":\"high\",\"dueDate\":\"$DUE\",\"estimatedMinutes\":90}")"
TASK=$(id_of)
contains "subject populated on task" '"name":"Physics"'
check "GET tasks" 200 "$(req "$BASE/api/tasks")"; contains "counts present" '"counts"'
check "GET tasks?due=upcoming" 200 "$(req "$BASE/api/tasks?due=upcoming")"; contains "upcoming match" 'Problem set 3'
check "GET tasks?q=problem" 200 "$(req "$BASE/api/tasks?q=problem")"; contains "search match" 'Problem set 3'
check "GET tasks?status=done" 200 "$(req "$BASE/api/tasks?status=done")"; contains "no done tasks yet" '"total":0'
check "POST cycle -> doing" 200 "$(req -X POST "$BASE/api/tasks/$TASK/cycle")"; contains "status doing" '"status":"doing"'
check "POST cycle -> done" 200 "$(req -X POST "$BASE/api/tasks/$TASK/cycle")"; contains "completedAt set" '"completedAt":"2'
check "PATCH task" 200 "$(req -X PATCH "$BASE/api/tasks/$TASK" -d '{"priority":"low"}')"

echo "— timetable (clash detection)"
check "POST slot" 201 "$(req -X POST "$BASE/api/timetable" -d "{\"subject\":\"$SUBJECT\",\"day\":2,\"start\":\"09:00\",\"end\":\"11:00\",\"kind\":\"class\",\"location\":\"Hall 1\"}")"
SLOT=$(id_of)
check "POST overlapping slot -> 409" 409 "$(req -X POST "$BASE/api/timetable" -d "{\"subject\":\"$SUBJECT\",\"day\":2,\"start\":\"10:00\",\"end\":\"12:00\"}")"
contains "conflict explains the clash" 'overlaps'
check "POST adjacent slot (no overlap)" 201 "$(req -X POST "$BASE/api/timetable" -d "{\"subject\":\"$SUBJECT\",\"day\":2,\"start\":\"11:00\",\"end\":\"12:00\"}")"
SLOT2=$(id_of)
check "POST slot end before start" 422 "$(req -X POST "$BASE/api/timetable" -d "{\"subject\":\"$SUBJECT\",\"day\":3,\"start\":\"14:00\",\"end\":\"13:00\"}")"
check "PATCH slot into a clash -> 409" 409 "$(req -X PATCH "$BASE/api/timetable/$SLOT2" -d '{"start":"09:30"}')"
check "GET timetable" 200 "$(req "$BASE/api/timetable")"

echo "— lessons, goals, progress"
check "POST lesson" 201 "$(req -X POST "$BASE/api/lessons" -d "{\"subject\":\"$SUBJECT\",\"topic\":\"Kinematics\",\"minutes\":60,\"confidence\":4}")"
LESSON=$(id_of)
check "POST lesson (0 minutes)" 422 "$(req -X POST "$BASE/api/lessons" -d "{\"subject\":\"$SUBJECT\",\"topic\":\"X\",\"minutes\":0}")"
check "GET lessons" 200 "$(req "$BASE/api/lessons")"; contains "total minutes summed" '"totalMinutes":60'
TODAY="$(date +%Y-%m-%d)"
check "PUT goal" 201 "$(req -X PUT "$BASE/api/goals" -d "{\"day\":\"$TODAY\",\"targetMinutes\":120,\"note\":\"Focus\"}")"
contains "goal progress computed from lessons" '"achievedMinutes":60'
contains "percent computed" '"percent":50'
check "PUT goal (below minimum)" 422 "$(req -X PUT "$BASE/api/goals" -d "{\"day\":\"$TODAY\",\"targetMinutes\":1}")"
check "GET stats/overview" 200 "$(req "$BASE/api/stats/overview?weeks=4")"; contains "streak computed" '"streak":1'
contains "subject breakdown" '"bySubject"'
contains "task completion rate" '"completionRate"'

echo "— reminders"
PAST="$(date -u -d '-1 hour' +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u -v-1H +%Y-%m-%dT%H:%M:%SZ)"
check "POST reminder" 201 "$(req -X POST "$BASE/api/reminders" -d "{\"message\":\"Submit lab report\",\"remindAt\":\"$PAST\"}")"
REMINDER=$(id_of)
check "GET reminders/due" 200 "$(req "$BASE/api/reminders/due")"; contains "past reminder is due" 'Submit lab report'
check "POST reminder ack" 200 "$(req -X POST "$BASE/api/reminders/$REMINDER/ack")"
check "GET reminders/due after ack" 200 "$(req "$BASE/api/reminders/due")"; contains "no longer due" '"reminders":\[\]'

echo "— isolation & cleanup"
JAR2="$(mktemp)"
curl -s -o /dev/null -c "$JAR2" -H 'Content-Type: application/json' -X POST "$BASE/api/auth/register" -d "{\"name\":\"Other\",\"email\":\"o_$RANDOM@ex.com\",\"password\":\"secret12345\"}"
code=$(curl -s -o "$TMP" -w '%{http_code}' -b "$JAR2" -X PATCH "$BASE/api/tasks/$TASK" -H 'Content-Type: application/json' -d '{"title":"hacked"}')
check "another user cannot edit my task" 404 "$code"
code=$(curl -s -o "$TMP" -w '%{http_code}' -b "$JAR2" "$BASE/api/subjects"); check "other user has own empty list" 200 "$code"
contains "isolation holds" '"subjects":\[\]'
check "DELETE lesson" 204 "$(req -X DELETE "$BASE/api/lessons/$LESSON")"
check "DELETE slot" 204 "$(req -X DELETE "$BASE/api/timetable/$SLOT")"
check "DELETE subject cascades" 204 "$(req -X DELETE "$BASE/api/subjects/$SUBJECT")"
check "GET timetable after cascade" 200 "$(req "$BASE/api/timetable")"; contains "slots removed with subject" '"slots":\[\]'
check "GET tasks after cascade" 200 "$(req "$BASE/api/tasks")"; contains "task kept but unlinked" '"subject":null'
check "DELETE task" 204 "$(req -X DELETE "$BASE/api/tasks/$TASK")"
check "POST logout" 200 "$(req -X POST "$BASE/api/auth/logout")"
check "GET subjects after logout" 401 "$(req "$BASE/api/subjects")"

rm -f "$JAR" "$JAR2" "$TMP"
echo; echo "  $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
