#!/bin/zsh
# End-to-end API test
set -e
B=http://localhost:4000
J1=/tmp/admin.jar
J2=/tmp/teacher.jar

echo "== admin login =="
curl -s -X POST $B/api/auth/login -H 'Content-Type: application/json' -d '{"username":"admin","password":"Admin@123"}' -c $J1
echo

echo "== create class =="
curl -s -X POST $B/api/classes -H 'Content-Type: application/json' -b $J1 -d '{"name":"Class 10","section":"A","academic_year":"2025-26"}'
curl -s -X POST $B/api/classes -H 'Content-Type: application/json' -b $J1 -d '{"name":"Class 10","section":"B","academic_year":"2025-26"}'
echo

echo "== create teacher (perm: create tests, export) =="
curl -s -X POST $B/api/users -H 'Content-Type: application/json' -b $J1 -d '{"username":"sharma","password":"Teacher@123","full_name":"R.K. Sharma","role":"teacher","email":"rk@example.com","can_create_tests":true,"can_export":true,"can_edit_marks":true}'
echo
echo "== assign teacher to class 1 =="
curl -s -X POST $B/api/users/2/classes -H 'Content-Type: application/json' -b $J1 -d '{"class_ids":[1]}'
echo

echo "== teacher sees only class 1 =="
curl -s $B/api/classes -b $J2 | head -c 400; echo
curl -s -X POST $B/api/auth/login -H 'Content-Type: application/json' -d '{"username":"sharma","password":"Teacher@123"}' -c $J2 > /dev/null
curl -s $B/api/classes -b $J2
echo

echo "== teacher forbidden: create class (expect 403) =="
curl -s -o /dev/null -w '%{http_code}' -X POST $B/api/classes -H 'Content-Type: application/json' -b $J2 -d '{"name":"X"}'
echo

echo "== add students =="
for i in 1 2 3 4 5; do
  curl -s -X POST $B/api/students -H 'Content-Type: application/json' -b $J1 -d "{\"admission_no\":\"ADM00$i\",\"name\":\"Student $i\",\"class_id\":1,\"guardian_phone\":\"981000000$i\"}"
done
echo

echo "== student list (teacher) =="
curl -s "$B/api/students" -b $J2 | python3 -c 'import json,sys; d=json.load(sys.stdin); print("total:", d["total"])'

echo "== teacher cannot see students of class 2 (empty) =="
curl -s "$B/api/classes/2/students" -b $J2 -o /dev/null -w '%{http_code}'; echo
echo "== teacher cannot view student of other class =="
curl -s -X POST $B/api/students -H 'Content-Type: application/json' -b $J1 -d '{"admission_no":"ADM006","name":"Other Student","class_id":2}' > /dev/null
curl -s "$B/api/students/6" -b $J2 -o /dev/null -w '%{http_code}'; echo

echo "== create test (teacher, permitted) =="
curl -s -X POST $B/api/tests -H 'Content-Type: application/json' -b $J2 -d '{"name":"Unit Test 1","subject":"Mathematics","test_date":"2026-01-15","max_marks":100,"pass_marks":35,"class_ids":[1]}'
echo
echo "== teacher cannot create test for class 2 (expect 403) =="
curl -s -o /dev/null -w '%{http_code}' -X POST $B/api/tests -H 'Content-Type: application/json' -b $J2 -d '{"name":"X","subject":"X","test_date":"2026-01-15","max_marks":10,"class_ids":[2]}'
echo
echo "== duplicate test blocked (expect 409) =="
curl -s -o /dev/null -w '%{http_code}' -X POST $B/api/tests -H 'Content-Type: application/json' -b $J2 -d '{"name":"Unit Test 1","subject":"Mathematics","test_date":"2026-01-15","max_marks":100,"pass_marks":35,"class_ids":[1]}'
echo

echo "== roster =="
curl -s $B/api/tests/1/roster -b $J2 | python3 -c 'import json,sys; d=json.load(sys.stdin); print("roster size:", len(d["roster"]))'

echo "== save attendance =="
python3 - <<'EOF' > /tmp/att.json
import json
entries = [{"student_id": i, "status": "present" if i in (1,2,3,4) else "absent"} for i in range(1, 6)]
print(json.dumps({"entries": entries}))
EOF
curl -s -X POST $B/api/tests/1/attendance -H 'Content-Type: application/json' -b $J2 -d @/tmp/att.json
echo
echo "== overwrite without flag (expect 409) =="
curl -s -o /dev/null -w '%{http_code}' -X POST $B/api/tests/1/attendance -H 'Content-Type: application/json' -b $J2 -d @/tmp/att.json
echo

echo "== marks: absent student blocked (expect 400) =="
python3 - <<'EOF' > /tmp/marks_bad.json
import json
print(json.dumps({"entries": [{"student_id": 1, "marks": 80}, {"student_id": 5, "marks": 50}]}))
EOF
curl -s -X POST $B/api/tests/1/marks -H 'Content-Type: application/json' -b $J2 -d @/tmp/marks_bad.json -o /dev/null -w '%{http_code}'; echo

echo "== marks: exceeding max blocked (expect 400) =="
python3 - <<'EOF' > /tmp/marks_max.json
import json
print(json.dumps({"entries": [{"student_id": 1, "marks": 120}]}))
EOF
curl -s -X POST $B/api/tests/1/marks -H 'Content-Type: application/json' -b $J2 -d @/tmp/marks_max.json -o /dev/null -w '%{http_code}'; echo

echo "== marks: valid (with tie for rank) =="
python3 - <<'EOF' > /tmp/marks.json
import json
print(json.dumps({"entries": [{"student_id": 1, "marks": 80}, {"student_id": 2, "marks": 80}, {"student_id": 3, "marks": 40}, {"student_id": 4, "marks": 30}]}))
EOF
curl -s -X POST $B/api/tests/1/marks -H 'Content-Type: application/json' -b $J2 -d @/tmp/marks.json
echo

echo "== results =="
curl -s $B/api/tests/1/results -b $J2 | python3 -m json.tool
