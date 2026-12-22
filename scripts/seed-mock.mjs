// Seed realistic demonstration records into the configured Masomo database.
// Safe to run repeatedly: every mock row uses a deterministic id or natural key
// and existing financial ledger rows are never updated or deleted.
import "dotenv/config";
import { Client } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const client = new Client({ connectionString });
await client.connect();

const now = new Date();
const dayMs = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(now.getTime() - days * dayMs);
const dateOnly = (date) => date.toISOString().slice(0, 10);

const q = (text, params = []) => client.query(text, params);

async function insertRows(prefix, suffix, rows, paramsPerRow) {
  if (!rows.length) return;
  const batchSize = Math.max(1, Math.floor(60000 / paramsPerRow));
  for (let start = 0; start < rows.length; start += batchSize) {
    const batch = rows.slice(start, start + batchSize);
    const placeholders = batch.map((_, rowIndex) => {
      const base = rowIndex * paramsPerRow;
      return `(${Array.from({ length: paramsPerRow }, (_, i) => `$${base + i + 1}`).join(", ")})`;
    });
    await q(`${prefix} VALUES ${placeholders.join(", ")} ${suffix}`, batch.flat());
  }
}

const SUBJECTS = [
  ["ENG", "English", "#E0F2FE", "#075985", true],
  ["KIS", "Kiswahili", "#FCE7F3", "#9D174D", true],
  ["MAT", "Mathematics", "#EDE9FE", "#5B21B6", true],
  ["BIO", "Biology", "#DCFCE7", "#166534", true],
  ["CHE", "Chemistry", "#FEF3C7", "#92400E", true],
  ["PHY", "Physics", "#DBEAFE", "#1D4ED8", true],
  ["HIS", "History & Citizenship", "#FFE4E6", "#9F1239", false],
  ["GEO", "Geography", "#D1FAE5", "#065F46", false],
  ["BST", "Business Studies", "#FEF9C3", "#854D0E", false],
  ["CST", "Computer Studies", "#E0E7FF", "#3730A3", false],
];

const TEACHERS = [
  ["mock_staff_001", "Grace Wanjiku Mwangi", "GW", "grace.mwangi@testridge.ac.ke", "+254711000101", "2016-01-12"],
  ["mock_staff_002", "Peter Ochieng Otieno", "PO", "peter.otieno@testridge.ac.ke", "+254711000102", "2017-05-03"],
  ["mock_staff_003", "Samuel Kiprop Cheruiyot", "SK", "samuel.cheruiyot@testridge.ac.ke", "+254711000103", "2014-09-01"],
  ["mock_staff_004", "Mary Njeri Kamau", "MN", "mary.kamau@testridge.ac.ke", "+254711000104", "2018-01-15"],
  ["mock_staff_005", "Joseph Mutua Nzioka", "JM", "joseph.nzioka@testridge.ac.ke", "+254711000105", "2015-08-24"],
  ["mock_staff_006", "Faith Chebet Rono", "FC", "faith.rono@testridge.ac.ke", "+254711000106", "2019-04-08"],
  ["mock_staff_007", "Daniel Barasa Wekesa", "DW", "daniel.wekesa@testridge.ac.ke", "+254711000107", "2020-01-06"],
  ["mock_staff_008", "Esther Nyambura Kariuki", "EN", "esther.kariuki@testridge.ac.ke", "+254711000108", "2017-09-11"],
  ["mock_staff_009", "Brian Omondi Owino", "BO", "brian.owino@testridge.ac.ke", "+254711000109", "2021-01-18"],
  ["mock_staff_010", "Lucy Achieng Odhiambo", "LO", "lucy.odhiambo@testridge.ac.ke", "+254711000110", "2020-05-04"],
];

const CLASSES = [
  ["Form 1 Blue", "Form 1", "Blue", "Block A · Room 1", 42],
  ["Form 1 Red", "Form 1", "Red", "Block A · Room 2", 40],
  ["Form 2 Blue", "Form 2", "Blue", "Block B · Room 1", 42],
  ["Form 2 Gold", "Form 2", "Gold", "Block B · Room 2", 40],
  ["Form 3 Blue", "Form 3", "Blue", "Block C · Room 1", 38],
  ["Form 4 Blue", "Form 4", "Blue", "Block D · Room 1", 36],
];

const STUDENTS = [
  ["Brian", "Kimani", "MALE"],
  ["Cynthia", "Achieng", "FEMALE"],
  ["David", "Mutua", "MALE"],
  ["Faith", "Wambui", "FEMALE"],
  ["Ian", "Kiptoo", "MALE"],
  ["Joyce", "Muthoni", "FEMALE"],
  ["Kelvin", "Omondi", "MALE"],
  ["Lilian", "Chepkoech", "FEMALE"],
  ["Martin", "Njoroge", "MALE"],
  ["Mercy", "Atieno", "FEMALE"],
  ["Nicholas", "Karanja", "MALE"],
  ["Naomi", "Wanjala", "FEMALE"],
  ["Collins", "Kiprotich", "MALE"],
  ["Diana", "Nyambura", "FEMALE"],
  ["Eric", "Wafula", "MALE"],
  ["Gloria", "Makena", "FEMALE"],
  ["Hassan", "Abdi", "MALE"],
  ["Irene", "Chebet", "FEMALE"],
  ["James", "Muriithi", "MALE"],
  ["Janet", "Wairimu", "FEMALE"],
  ["Kevin", "Ochieng", "MALE"],
  ["Lydia", "Jepkosgei", "FEMALE"],
  ["Michael", "Mwangi", "MALE"],
  ["Nancy", "Wangari", "FEMALE"],
  ["Oliver", "Maina", "MALE"],
  ["Pauline", "Auma", "FEMALE"],
  ["Robert", "Kiptanui", "MALE"],
  ["Sharon", "Nafula", "FEMALE"],
  ["Timothy", "Kilonzo", "MALE"],
  ["Vivian", "Wanjiru", "FEMALE"],
  ["Wilson", "Kipruto", "MALE"],
  ["Yvonne", "Adhiambo", "FEMALE"],
  ["Zachary", "Mwenda", "MALE"],
  ["Beatrice", "Moraa", "FEMALE"],
  ["Charles", "Githinji", "MALE"],
  ["Dorcas", "Chepngeno", "FEMALE"],
].map(([firstName, lastName, gender], index) => {
  const classIndex = Math.floor(index / 6);
  const female = gender === "FEMALE";
  return {
    index,
    id: `mock_student_${String(index + 1).padStart(2, "0")}`,
    admNo: `TRA-2026-${String(101 + index)}`,
    firstName,
    lastName,
    gender,
    classIndex,
    boarding: index % 3 === 0 ? "BOARDER" : "DAY",
    guardianName: `${female ? "Mrs." : "Mr."} ${lastName}`,
    guardianPhone: `+2547${String(22000000 + index * 137).slice(0, 8)}`,
    relation: index % 2 === 0 ? "Mother" : "Father",
    upi: `UPI${String(1000000000 + index * 7919).slice(0, 11)}`,
  };
});

const FEE_STRUCTURES = [
  {
    id: "mock_fee_day",
    category: "DAY",
    items: [
      ["Tuition Fee", 12000],
      ["Meals & Lunch", 4500],
      ["Sports & Co-curricular", 1500],
      ["Examination & Assessment", 1200],
      ["ICT & Library", 1000],
    ],
  },
  {
    id: "mock_fee_boarder",
    category: "BOARDER",
    items: [
      ["Tuition Fee", 17000],
      ["Boarding & Meals", 15000],
      ["Sports & Co-curricular", 2000],
      ["Examination & Assessment", 1500],
      ["ICT & Library", 1000],
      ["Medical & Insurance", 1000],
    ],
  },
];

const EXAMS = [
  { key: "opener", id: "mock_exam_opener", name: "Term 2 Opener Exam", type: "Opener", status: "LOCKED", markOffset: 1 },
  { key: "mid", id: "mock_exam_mid", name: "Term 2 Mid-Term Exam", type: "Mid-Term", status: "OPEN", markOffset: 4 },
  { key: "end", id: "mock_exam_end", name: "Term 2 End-Term Exam", type: "End-Term", status: "PUBLISHED", markOffset: 9 },
];

const DISCIPLINE_RECORDS = [
  [2, "Latecoming", "MINOR", "Arrived 25 minutes after morning assembly without a note.", "Verbal warning and guardian notified by phone."],
  [8, "Uniform & grooming", "MINOR", "Reported to class without the required school sweater.", "Advised to correct grooming; parent informed via SMS."],
  [14, "Disruption in class", "MODERATE", "Repeatedly interrupted a Chemistry lesson after warnings.", "Break-time detention and written apology to the teacher."],
  [20, "Bullying or harassment", "SERIOUS", "Physically intimidated a younger learner during games time.", "Guidance counselling session, guardian meeting and two-week probation."],
  [26, "Property damage", "MODERATE", "Broke a laboratory beaker while handling equipment carelessly.", "Agreed to replace the beaker and completed a lab safety briefing."],
  [32, "Latecoming", "MINOR", "Missed roll call at the start of the morning session.", "Verbal warning and attendance monitoring."],
  [5, "Disruption in class", "MINOR", "Used a mobile phone during a Mathematics lesson.", "Phone confiscated for collection by guardian; warning issued."],
  [11, "Other", "MODERATE", "Left school compound without permission during lunch break.", "Disciplinary committee review and guardian meeting scheduled."],
];

const LESSON_PLAN_TOPICS = [
  "Linear equations and inequalities",
  "Cell structure and organisation",
  "Chemical bonding and structure",
  "Newton's laws of motion",
  "Comprehension and summary writing",
  "Ufahamu na ufupisho",
  "Map reading and interpretation",
  "Demand and supply",
  "Spreadsheet formulas and functions",
  "Kenyan history: constitutional milestones",
  "Trigonometric ratios",
  "Ecology and conservation",
];

const INVENTORY_ITEMS = [
  ["INV-001", "Form 4 Mathematics Learner Books", "Textbooks", 48, "copies", "Library Store", "GOOD", 850, "Esther Nyambura Kariuki", "Class set for Form 4 candidates."],
  ["INV-002", "Student Double Desks", "Furniture", 80, "pcs", "Block A & B Classrooms", "GOOD", 6500, "Peter Ochieng Otieno", "Inspect hinges at the end of each term."],
  ["INV-003", "Compound Microscopes", "Lab Equipment", 12, "pcs", "Biology Laboratory", "GOOD", 18500, "Samuel Kiprop Cheruiyot", "Stored in locked laboratory cabinets."],
  ["INV-004", "Learner Chromebooks", "ICT Equipment", 20, "pcs", "ICT Laboratory", "NEW", 32000, "Brian Omondi Owino", "Charging trolley located in the ICT lab."],
  ["INV-005", "Size 5 Footballs", "Sports Equipment", 18, "pcs", "Sports Store", "GOOD", 1800, "Daniel Barasa Wekesa", "Used for games lessons and school fixtures."],
  ["INV-006", "A4 Printing Paper", "Stationery", 35, "reams", "Administration Store", "GOOD", 950, "Mary Njeri Kamau", "Monitor monthly consumption."],
  ["INV-007", "Disinfectant 5L", "Cleaning Supplies", 14, "jerrycans", "Store Room B", "FAIR", 1200, "Lucy Achieng Odhiambo", "Reorder when stock falls below 10 units."],
  ["INV-008", "Cooking Gas Cylinders 13kg", "Kitchen", 8, "cylinders", "School Kitchen", "GOOD", 3200, "Faith Chebet Rono", "Swap empty cylinders with supplier monthly."],
  ["INV-009", "Kiswahili Fasihi Set Books", "Textbooks", 60, "copies", "Library", "GOOD", 620, "Esther Nyambura Kariuki", "Includes study guides for Form 3 and 4."],
  ["INV-010", "Portable Projector", "ICT Equipment", 2, "pcs", "Block C Classroom", "POOR", 42000, "Joseph Mutua Nzioka", "Lamp replacement has been requested."],
];

const COMMUNICATIONS = [
  {
    id: "mock_comm_01",
    audience: "ALL",
    channel: "SMS",
    classIndex: null,
    studentIndex: null,
    subject: "Term 2 closing date reminder",
    body: "Dear parent/guardian, kindly note that Term 2 closes on Friday at 3:00 pm. Buses will depart at 3:30 pm. Thank you.",
    status: "SENT",
    recipientCount: STUDENTS.length,
    daysAgo: 2,
  },
  {
    id: "mock_comm_02",
    audience: "ALL",
    channel: "EMAIL",
    classIndex: null,
    studentIndex: null,
    subject: "Term 2 mid-term examination timetable",
    body: "The Term 2 mid-term examination timetable has been published. Please help your child prepare and ensure they report by 7:30 am each day.",
    status: "SENT",
    recipientCount: STUDENTS.length,
    daysAgo: 5,
  },
  {
    id: "mock_comm_03",
    audience: "CLASS",
    channel: "SMS",
    classIndex: 0,
    studentIndex: null,
    subject: "Form 1 Blue parents meeting",
    body: "A short parents meeting for Form 1 Blue will be held on Saturday at 10:00 am in the school hall. Your attendance is appreciated.",
    status: "SENT",
    recipientCount: 6,
    daysAgo: 3,
  },
  {
    id: "mock_comm_04",
    audience: "STUDENT",
    channel: "CALL",
    classIndex: null,
    studentIndex: 10,
    subject: "Follow-up on school fees balance",
    body: "Called guardian to discuss the outstanding Term 2 fee balance and agreed on a payment plan before the mid-term break.",
    status: "SENT",
    recipientCount: 1,
    daysAgo: 1,
  },
  {
    id: "mock_comm_05",
    audience: "STUDENT",
    channel: "SMS",
    classIndex: null,
    studentIndex: 8,
    subject: "Attendance follow-up",
    body: "We noted an absence from school. Please share the reason and ensure the learner catches up on missed lessons.",
    status: "SENT",
    recipientCount: 1,
    daysAgo: 3,
  },
  {
    id: "mock_comm_06",
    audience: "CLASS",
    channel: "IN_APP",
    classIndex: 3,
    studentIndex: null,
    subject: "Form 2 Gold science fair preparation",
    body: "Form 2 Gold learners should submit their science fair project topics by Friday. Parents are welcome to assist with materials.",
    status: "DRAFT",
    recipientCount: 6,
    daysAgo: 0,
  },
];

try {
  await q("BEGIN");

  const schoolResult = await q(`SELECT * FROM "School" ORDER BY "createdAt" ASC LIMIT 1`);
  const school = schoolResult.rows[0];
  if (!school) throw new Error("No school found. Complete initial setup before seeding mock data.");

  const termResult = await q(
    `SELECT * FROM "Term" WHERE "schoolId" = $1 ORDER BY "isActive" DESC, year DESC, label ASC LIMIT 1`,
    [school.id],
  );
  const term = termResult.rows[0];
  if (!term) throw new Error("No term found. Create a term before seeding mock data.");

  const userResult = await q(
    `SELECT id, name, role FROM "User" WHERE "schoolId" = $1 ORDER BY CASE WHEN role = 'BURSAR' THEN 0 WHEN role = 'PRINCIPAL' THEN 1 ELSE 2 END LIMIT 1`,
    [school.id],
  );
  const recorder = userResult.rows[0] ?? null;

  // Subjects
  const subjectIds = [];
  for (let i = 0; i < SUBJECTS.length; i += 1) {
    const [code, name, colorBg, colorFg, core] = SUBJECTS[i];
    const result = await q(
      `INSERT INTO "Subject" (id, "schoolId", code, name, "colorBg", "colorFg", core, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
       ON CONFLICT ("schoolId", code) DO UPDATE SET
         name = EXCLUDED.name,
         "colorBg" = EXCLUDED."colorBg",
         "colorFg" = EXCLUDED."colorFg",
         core = EXCLUDED.core,
         "updatedAt" = EXCLUDED."updatedAt"
       RETURNING id`,
      [`mock_subject_${code.toLowerCase()}`, school.id, code, name, colorBg, colorFg, core, now],
    );
    subjectIds.push(result.rows[0].id);
  }

  // Teachers and subject links
  const teacherIds = [];
  for (let i = 0; i < TEACHERS.length; i += 1) {
    const [id, name, initials, email, phone, joinedAt] = TEACHERS[i];
    await q(
      `INSERT INTO "StaffMember" (id, "schoolId", name, initials, tsc, role, status, "maxPerDay", phone, email, "joinedAt", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, 'TEACHER', 'ACTIVE', 6, $6, $7, $8, $9, $9)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         initials = EXCLUDED.initials,
         tsc = EXCLUDED.tsc,
         role = EXCLUDED.role,
         status = EXCLUDED.status,
         "maxPerDay" = EXCLUDED."maxPerDay",
         phone = EXCLUDED.phone,
         email = EXCLUDED.email,
         "joinedAt" = EXCLUDED."joinedAt",
         "updatedAt" = EXCLUDED."updatedAt"`,
      [id, school.id, name, initials, `TSC-${String(40000 + i * 113)}`, phone, email, `${joinedAt}T00:00:00.000Z`, now],
    );
    teacherIds.push(id);
    await q(
      `INSERT INTO "StaffSubject" ("staffId", "subjectId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [id, subjectIds[i]],
    );
  }

  // Classes and class-teacher links
  const classIds = [];
  for (let i = 0; i < CLASSES.length; i += 1) {
    const [name, level, stream, room, capacity] = CLASSES[i];
    const result = await q(
      `INSERT INTO "SchoolClass" (id, "schoolId", name, level, stream, room, capacity, "classTeacherId", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
       ON CONFLICT ("schoolId", name) DO UPDATE SET
         level = EXCLUDED.level,
         stream = EXCLUDED.stream,
         room = EXCLUDED.room,
         capacity = EXCLUDED.capacity,
         "classTeacherId" = EXCLUDED."classTeacherId",
         "updatedAt" = EXCLUDED."updatedAt"
       RETURNING id`,
      [`mock_class_${i + 1}`, school.id, name, level, stream, room, capacity, teacherIds[i % teacherIds.length], now],
    );
    const classId = result.rows[0].id;
    classIds.push(classId);
    await q(
      `INSERT INTO "StaffClass" ("staffId", "classId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [teacherIds[i % teacherIds.length], classId],
    );
  }

  // Give each subject teacher access to all streams that take their subject.
  for (let subjectIndex = 0; subjectIndex < subjectIds.length; subjectIndex += 1) {
    for (const classId of classIds) {
      await q(
        `INSERT INTO "StaffClass" ("staffId", "classId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [teacherIds[subjectIndex], classId],
      );
    }
  }

  // Learners
  const studentIds = [];
  for (const student of STUDENTS) {
    const result = await q(
      `INSERT INTO "Student" (
         id, "schoolId", "admNo", "firstName", "lastName", gender, "classId", upi,
         "guardianName", "guardianPhone", relation, boarding, status, "createdAt", "updatedAt"
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'ACTIVE', $13, $13)
       ON CONFLICT ("schoolId", "admNo") DO UPDATE SET
         "firstName" = EXCLUDED."firstName",
         "lastName" = EXCLUDED."lastName",
         gender = EXCLUDED.gender,
         "classId" = EXCLUDED."classId",
         upi = EXCLUDED.upi,
         "guardianName" = EXCLUDED."guardianName",
         "guardianPhone" = EXCLUDED."guardianPhone",
         relation = EXCLUDED.relation,
         boarding = EXCLUDED.boarding,
         status = 'ACTIVE',
         "updatedAt" = EXCLUDED."updatedAt"
       RETURNING id`,
      [
        student.id,
        school.id,
        student.admNo,
        student.firstName,
        student.lastName,
        student.gender,
        classIds[student.classIndex],
        student.upi,
        student.guardianName,
        student.guardianPhone,
        student.relation,
        student.boarding,
        now,
      ],
    );
    studentIds.push(result.rows[0].id);
  }

  // Allocations: one specialist teacher per subject across all classes.
  for (let classIndex = 0; classIndex < classIds.length; classIndex += 1) {
    for (let subjectIndex = 0; subjectIndex < subjectIds.length; subjectIndex += 1) {
      await q(
        `INSERT INTO "Allocation" (id, "classId", "subjectId", "teacherId", "periodsPerWeek", "doubleBlocks", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, 4, 0, $5, $5)
         ON CONFLICT ("classId", "subjectId") DO UPDATE SET
           "teacherId" = EXCLUDED."teacherId",
           "periodsPerWeek" = EXCLUDED."periodsPerWeek",
           "updatedAt" = EXCLUDED."updatedAt"`,
        [
          `mock_alloc_${classIndex + 1}_${subjectIndex + 1}`,
          classIds[classIndex],
          subjectIds[subjectIndex],
          teacherIds[subjectIndex],
          now,
        ],
      );
    }
  }

  // Published timetable for the active term: 8 periods × 5 days, rotating subjects
  // so no teacher is double-booked in the same period.
  const existingTimetable = await q(
    `SELECT id, version FROM "Timetable" WHERE id = 'mock_timetable_active' LIMIT 1`,
  );
  let timetableId;
  let timetableVersion;
  if (existingTimetable.rows[0]) {
    timetableId = existingTimetable.rows[0].id;
    timetableVersion = existingTimetable.rows[0].version;
    await q(
      `UPDATE "Timetable" SET status = 'PUBLISHED', "publishedAt" = $1, "generatedAt" = $1 WHERE id = $2`,
      [now, timetableId],
    );
    await q(`DELETE FROM "Lesson" WHERE "timetableId" = $1`, [timetableId]);
  } else {
    const versionResult = await q(
      `SELECT COALESCE(MAX(version), 0) + 1 AS next FROM "Timetable" WHERE "schoolId" = $1 AND "termId" = $2`,
      [school.id, term.id],
    );
    timetableVersion = Number(versionResult.rows[0].next);
    timetableId = "mock_timetable_active";
    await q(
      `INSERT INTO "Timetable" (id, "schoolId", "termId", version, status, score, "generatedAt", "publishedAt", "createdAt")
       VALUES ($1, $2, $3, $4, 'PUBLISHED', 96, $5, $5, $5)`,
      [timetableId, school.id, term.id, timetableVersion, now],
    );
  }

  const lessonRows = [];
  for (let classIndex = 0; classIndex < classIds.length; classIndex += 1) {
    for (let day = 0; day < 5; day += 1) {
      for (let period = 0; period < 8; period += 1) {
        const slot = day * 8 + period;
        const subjectIndex = (slot + classIndex) % subjectIds.length;
        lessonRows.push([
          `mock_lesson_${classIndex + 1}_${day}_${period}`,
          timetableId,
          classIds[classIndex],
          subjectIds[subjectIndex],
          teacherIds[subjectIndex],
          day,
          period,
          1,
          CLASSES[classIndex][3],
        ]);
      }
    }
  }
  await insertRows(
    `INSERT INTO "Lesson" (id, "timetableId", "classId", "subjectId", "teacherId", day, period, length, room)`,
    `ON CONFLICT (id) DO NOTHING`,
    lessonRows,
    9,
  );

  // Exams and marks
  for (const exam of EXAMS) {
    await q(
      `INSERT INTO "Exam" (id, "schoolId", "termId", name, type, "maxMarks", status, "publishedAt", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, 100, $6, $7, $8, $8)
       ON CONFLICT (id) DO UPDATE SET
         "termId" = EXCLUDED."termId",
         name = EXCLUDED.name,
         type = EXCLUDED.type,
         "maxMarks" = EXCLUDED."maxMarks",
         status = EXCLUDED.status,
         "publishedAt" = EXCLUDED."publishedAt",
         "updatedAt" = EXCLUDED."updatedAt"`,
      [
        exam.id,
        school.id,
        term.id,
        exam.name,
        exam.type,
        exam.status,
        exam.status === "PUBLISHED" ? now : null,
        now,
      ],
    );

    if (exam.status === "DRAFT") continue;
    const markRows = [];
    for (let studentIndex = 0; studentIndex < STUDENTS.length; studentIndex += 1) {
      for (let subjectIndex = 0; subjectIndex < subjectIds.length; subjectIndex += 1) {
        const score = Math.min(
          98,
          42 + ((studentIndex * 17 + subjectIndex * 13 + exam.markOffset * 11) % 57),
        );
        markRows.push([
          `mock_mark_${exam.key}_${studentIndex + 1}_${subjectIndex + 1}`,
          exam.id,
          studentIds[studentIndex],
          subjectIds[subjectIndex],
          score,
          false,
          now,
        ]);
      }
    }
    await insertRows(
      `INSERT INTO "Mark" (id, "examId", "studentId", "subjectId", score, absent, "updatedAt")`,
      `ON CONFLICT (id) DO UPDATE SET score = EXCLUDED.score, absent = false, "updatedAt" = EXCLUDED."updatedAt"`,
      markRows,
      7,
    );
  }

  // Fee structures for the active term
  for (const structure of FEE_STRUCTURES) {
    await q(
      `INSERT INTO "FeeStructure" (id, "schoolId", "termId", "classId", category, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, NULL, $4, $5, $5)
       ON CONFLICT (id) DO UPDATE SET
         "termId" = EXCLUDED."termId",
         "classId" = NULL,
         category = EXCLUDED.category,
         "updatedAt" = EXCLUDED."updatedAt"`,
      [structure.id, school.id, term.id, structure.category, now],
    );
    await q(`DELETE FROM "FeeItem" WHERE "feeStructureId" = $1`, [structure.id]);
    const itemRows = structure.items.map(([name, amount], index) => [
      `${structure.id}_item_${index + 1}`,
      structure.id,
      name,
      amount,
      index + 1,
    ]);
    await insertRows(
      `INSERT INTO "FeeItem" (id, "feeStructureId", name, amount, "sortOrder")`,
      `ON CONFLICT (id) DO NOTHING`,
      itemRows,
      5,
    );
  }

  // Charges, payments and compensating refunds posted through the ledger.
  const methods = ["MPESA", "CASH", "BANK"];
  for (const student of STUDENTS) {
    const studentId = studentIds[student.index];
    const structure = student.boarding === "BOARDER" ? FEE_STRUCTURES[1] : FEE_STRUCTURES[0];
    const chargeTotal = structure.items.reduce((sum, [, amount]) => sum + amount, 0);
    const chargeId = `mock_charge_${String(student.index + 1).padStart(2, "0")}`;

    const createdCharge = await q(
      `INSERT INTO "Charge" (id, "schoolId", "studentId", "termId", "createdAt")
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT ("studentId", "termId") DO NOTHING
       RETURNING id`,
      [chargeId, school.id, studentId, term.id, daysAgo(35)],
    );
    if (createdCharge.rows[0]) {
      const itemRows = structure.items.map(([name, amount], itemIndex) => [
        `${chargeId}_item_${itemIndex + 1}`,
        chargeId,
        name,
        amount,
      ]);
      await insertRows(
        `INSERT INTO "ChargeItem" (id, "chargeId", name, amount)`,
        `ON CONFLICT (id) DO NOTHING`,
        itemRows,
        4,
      );
    }
    await q(
      `INSERT INTO "LedgerEntry" (id, "schoolId", "studentId", "termId", type, amount, description, "chargeId", "recordedById", "createdAt")
       SELECT $1, $2, $3, $4, 'CHARGE'::"LedgerEntryType", $5, 'Term fee charge', $6, $7, $8
       WHERE NOT EXISTS (
         SELECT 1 FROM "LedgerEntry" WHERE "chargeId" = $6 AND type = 'CHARGE'
       )
       ON CONFLICT (id) DO NOTHING`,
      [
        `mock_ledger_charge_${String(student.index + 1).padStart(2, "0")}`,
        school.id,
        studentId,
        term.id,
        chargeTotal,
        chargeId,
        recorder?.id ?? null,
        daysAgo(35),
      ],
    );

    const plan = student.index % 5;
    const ratios = plan === 0 ? [0.6, 0.4] : plan === 1 ? [0.5, 0.3] : plan === 2 ? [0.5] : plan === 3 ? [0.3] : [0.1];
    const paymentIds = [];
    for (let paymentIndex = 0; paymentIndex < ratios.length; paymentIndex += 1) {
      const amount =
        plan === 0 && paymentIndex === ratios.length - 1
          ? chargeTotal - Math.round((chargeTotal * ratios[0]) / 100) * 100
          : Math.round((chargeTotal * ratios[paymentIndex]) / 100) * 100;
      if (amount <= 0) continue;
      const paymentId = `mock_payment_${String(student.index + 1).padStart(2, "0")}_${paymentIndex + 1}`;
      const receiptNo = `RCPT-2026-${String(1001 + student.index * 3 + paymentIndex)}`;
      const method = methods[(student.index + paymentIndex) % methods.length];
      const reference = `${method === "MPESA" ? "QK" : method === "BANK" ? "BNK" : "CSH"}-${String(700000 + student.index * 31 + paymentIndex).slice(0, 7)}`;
      const paidAt = daysAgo(28 - (student.index % 10) * 2 - paymentIndex);
      paymentIds.push(paymentId);

      await q(
        `INSERT INTO "Payment" (id, "schoolId", "studentId", "termId", "receiptNo", amount, method, reference, "paidAt", "recordedById", "createdAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $9)
         ON CONFLICT (id) DO NOTHING`,
        [paymentId, school.id, studentId, term.id, receiptNo, amount, method, reference, paidAt, recorder?.id ?? null],
      );
      await q(
        `INSERT INTO "LedgerEntry" (id, "schoolId", "studentId", "termId", type, amount, description, "receiptNo", reference, "paymentId", "recordedById", "createdAt")
         SELECT $1, $2, $3, $4, 'PAYMENT'::"LedgerEntryType", $5, 'Fee payment', $6, $7, $8, $9, $10
         WHERE NOT EXISTS (
           SELECT 1 FROM "LedgerEntry" WHERE "paymentId" = $8 AND type = 'PAYMENT'
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          `mock_ledger_payment_${String(student.index + 1).padStart(2, "0")}_${paymentIndex + 1}`,
          school.id,
          studentId,
          term.id,
          amount,
          receiptNo,
          reference,
          paymentId,
          recorder?.id ?? null,
          paidAt,
        ],
      );
    }

    if (student.index === 10 || student.index === 20) {
      const refundPaymentId = paymentIds[paymentIds.length - 1];
      const refundAmount = student.index === 10 ? 3000 : 2000;
      const paymentResult = await q(
        `SELECT amount, "receiptNo" FROM "Payment" WHERE id = $1`,
        [refundPaymentId],
      );
      const payment = paymentResult.rows[0];
      if (payment && refundAmount <= payment.amount) {
        await q(
          `INSERT INTO "LedgerEntry" (id, "schoolId", "studentId", "termId", type, amount, description, "receiptNo", reference, "paymentId", "recordedById", "createdAt")
           VALUES ($1, $2, $3, $4, 'REFUND'::"LedgerEntryType", $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT (id) DO NOTHING`,
          [
            `mock_ledger_refund_${String(student.index + 1).padStart(2, "0")}`,
            school.id,
            studentId,
            term.id,
            refundAmount,
            student.index === 10
              ? "Reimbursement: Overpayment on transport add-on"
              : "Reimbursement: Trip cancellation refund",
            payment.receiptNo,
            `RF-${String(2026001 + student.index)}`,
            refundPaymentId,
            recorder?.id ?? null,
            daysAgo(4),
          ],
        );
      }
    }
  }

  // Attendance for the six most recent weekdays before today.
  const schoolDays = [];
  for (let offset = 1; schoolDays.length < 6 && offset < 20; offset += 1) {
    const day = new Date(now.getTime() - offset * dayMs);
    const weekday = day.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    schoolDays.push(dateOnly(day));
  }
  const attendanceRows = [];
  for (const student of STUDENTS) {
    for (let dayIndex = 0; dayIndex < schoolDays.length; dayIndex += 1) {
      const marker = (student.index * 7 + dayIndex * 3) % 20;
      const status = marker === 0 ? "ABSENT" : marker === 1 ? "LATE" : marker === 2 ? "EXCUSED" : "PRESENT";
      const note =
        status === "LATE"
          ? "Arrived 15 minutes late"
          : status === "EXCUSED"
            ? "Medical appointment"
            : "";
      attendanceRows.push([
        `mock_att_${String(student.index + 1).padStart(2, "0")}_${schoolDays[dayIndex].replaceAll("-", "")}`,
        school.id,
        studentIds[student.index],
        classIds[student.classIndex],
        schoolDays[dayIndex],
        status,
        note,
        recorder?.id ?? null,
        now,
        now,
      ]);
    }
  }
  await insertRows(
    `INSERT INTO "Attendance" (id, "schoolId", "studentId", "classId", date, status, note, "recordedById", "createdAt", "updatedAt")`,
    `ON CONFLICT ("studentId", date) DO NOTHING`,
    attendanceRows,
    10,
  );
  await q(
    `UPDATE "Student" s
     SET "attendanceTotal" = agg.total,
         "attendancePresent" = agg.present,
         "updatedAt" = NOW()
     FROM (
       SELECT "studentId",
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status IN ('PRESENT', 'LATE'))::int AS present
       FROM "Attendance"
       WHERE "studentId" = ANY($1::text[])
       GROUP BY "studentId"
     ) agg
     WHERE s.id = agg."studentId"`,
    [studentIds],
  );

  // Discipline records
  for (let i = 0; i < DISCIPLINE_RECORDS.length; i += 1) {
    const [studentIndex, category, severity, description, actionTaken] = DISCIPLINE_RECORDS[i];
    const status = i < 3 || i === 5 ? "RESOLVED" : "OPEN";
    await q(
      `INSERT INTO "DisciplineRecord" (
         id, "schoolId", "studentId", "incidentDate", category, severity, description,
         "actionTaken", status, "reportedById", "resolvedAt", "createdAt", "updatedAt"
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (id) DO UPDATE SET
         "studentId" = EXCLUDED."studentId",
         "incidentDate" = EXCLUDED."incidentDate",
         category = EXCLUDED.category,
         severity = EXCLUDED.severity,
         description = EXCLUDED.description,
         "actionTaken" = EXCLUDED."actionTaken",
         status = EXCLUDED.status,
         "reportedById" = EXCLUDED."reportedById",
         "resolvedAt" = EXCLUDED."resolvedAt",
         "updatedAt" = EXCLUDED."updatedAt"`,
      [
        `mock_discipline_${String(i + 1).padStart(2, "0")}`,
        school.id,
        studentIds[studentIndex],
        dateOnly(daysAgo(2 + i * 2)),
        category,
        severity,
        description,
        actionTaken,
        status,
        recorder?.id ?? null,
        status === "RESOLVED" ? daysAgo(i) : null,
        daysAgo(2 + i * 2),
        daysAgo(i),
      ],
    );
  }

  // Lesson plans for the active term
  const planStatuses = ["APPROVED", "SUBMITTED", "DRAFT"];
  for (let i = 0; i < LESSON_PLAN_TOPICS.length; i += 1) {
    const classIndex = i % classIds.length;
    const subjectIndex = i % subjectIds.length;
    const week = ((i * 2) % 6) + 1;
    const subjectName = SUBJECTS[subjectIndex][1];
    await q(
      `INSERT INTO "LessonPlan" (
         id, "schoolId", "termId", "classId", "subjectId", "teacherId", week, title,
         objectives, activities, resources, status, "createdAt", "updatedAt"
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (id) DO UPDATE SET
         "termId" = EXCLUDED."termId",
         "classId" = EXCLUDED."classId",
         "subjectId" = EXCLUDED."subjectId",
         "teacherId" = EXCLUDED."teacherId",
         week = EXCLUDED.week,
         title = EXCLUDED.title,
         objectives = EXCLUDED.objectives,
         activities = EXCLUDED.activities,
         resources = EXCLUDED.resources,
         status = EXCLUDED.status,
         "updatedAt" = EXCLUDED."updatedAt"`,
      [
        `mock_plan_${String(i + 1).padStart(2, "0")}`,
        school.id,
        term.id,
        classIds[classIndex],
        subjectIds[subjectIndex],
        teacherIds[subjectIndex],
        week,
        LESSON_PLAN_TOPICS[i],
        `By the end of the lesson, learners should explain and apply the key concepts of ${LESSON_PLAN_TOPICS[i].toLowerCase()} in ${subjectName}.`,
        "Starter discussion, guided examples, pair/group practice, and a short consolidation exercise.",
        "Approved course textbook, chalkboard, lesson notes and practice worksheets.",
        planStatuses[i % planStatuses.length],
        daysAgo(14 - i),
        daysAgo(7 - (i % 5)),
      ],
    );
  }

  // Inventory and asset register
  for (let i = 0; i < INVENTORY_ITEMS.length; i += 1) {
    const [code, name, category, quantity, unit, location, condition, unitCost, custodian, notes] =
      INVENTORY_ITEMS[i];
    await q(
      `INSERT INTO "InventoryItem" (
         id, "schoolId", code, name, category, quantity, unit, location, condition,
         "unitCost", custodian, notes, "lastCheckedAt", "createdAt", "updatedAt"
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (id) DO UPDATE SET
         code = EXCLUDED.code,
         name = EXCLUDED.name,
         category = EXCLUDED.category,
         quantity = EXCLUDED.quantity,
         unit = EXCLUDED.unit,
         location = EXCLUDED.location,
         condition = EXCLUDED.condition,
         "unitCost" = EXCLUDED."unitCost",
         custodian = EXCLUDED.custodian,
         notes = EXCLUDED.notes,
         "lastCheckedAt" = EXCLUDED."lastCheckedAt",
         "updatedAt" = EXCLUDED."updatedAt"`,
      [
        `mock_inventory_${String(i + 1).padStart(2, "0")}`,
        school.id,
        code,
        name,
        category,
        quantity,
        unit,
        location,
        condition,
        unitCost,
        custodian,
        notes,
        dateOnly(daysAgo(5 + i)),
        daysAgo(60),
        daysAgo(2 + (i % 4)),
      ],
    );
  }

  // Parent communication log
  for (const comm of COMMUNICATIONS) {
    const created = daysAgo(comm.daysAgo);
    await q(
      `INSERT INTO "ParentCommunication" (
         id, "schoolId", "studentId", "classId", audience, channel, subject, body,
         status, "recipientCount", "sentAt", "createdById", "createdAt"
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (id) DO UPDATE SET
         "studentId" = EXCLUDED."studentId",
         "classId" = EXCLUDED."classId",
         audience = EXCLUDED.audience,
         channel = EXCLUDED.channel,
         subject = EXCLUDED.subject,
         body = EXCLUDED.body,
         status = EXCLUDED.status,
         "recipientCount" = EXCLUDED."recipientCount",
         "sentAt" = EXCLUDED."sentAt",
         "createdById" = EXCLUDED."createdById"`,
      [
        comm.id,
        school.id,
        comm.studentIndex === null ? null : studentIds[comm.studentIndex],
        comm.classIndex === null ? null : classIds[comm.classIndex],
        comm.audience,
        comm.channel,
        comm.subject,
        comm.body,
        comm.status,
        comm.recipientCount,
        comm.status === "SENT" ? created : null,
        recorder?.id ?? null,
        created,
      ],
    );
  }

  // One audit entry so the demo data is visible in the audit trail.
  await q(
    `INSERT INTO "AuditLog" (id, "schoolId", "actorId", "actorName", role, action, "entityType", "entityId", summary, outcome, "at")
     VALUES ($1, $2, $3, $4, $5, 'mock.data.seeded', 'school', $2, $6, 'SUCCESS', $7)
     ON CONFLICT (id) DO UPDATE SET summary = EXCLUDED.summary, "at" = EXCLUDED."at"`,
    [
      "mock_seed_audit",
      school.id,
      recorder?.id ?? null,
      recorder?.name ?? "System seed",
      recorder?.role ?? null,
      `Seeded demonstration data: 6 classes, ${SUBJECTS.length} subjects, ${TEACHERS.length} teachers, ${STUDENTS.length} learners, timetable, exams, fee structures, finances, attendance, discipline, lesson plans, inventory and parent communication`,
      now,
    ],
  );

  await q("COMMIT");

  const summary = await q(
    `SELECT
       (SELECT COUNT(*) FROM "Student" WHERE "schoolId" = $1 AND "admNo" LIKE 'TRA-2026-%') AS students,
       (SELECT COUNT(*) FROM "SchoolClass" WHERE "schoolId" = $1 AND name IN ('Form 1 Blue','Form 1 Red','Form 2 Blue','Form 2 Gold','Form 3 Blue','Form 4 Blue')) AS classes,
       (SELECT COUNT(*) FROM "Subject" WHERE "schoolId" = $1 AND code = ANY($2::text[])) AS subjects,
       (SELECT COUNT(*) FROM "StaffMember" WHERE "schoolId" = $1 AND id LIKE 'mock_staff_%') AS teachers,
       (SELECT COUNT(*) FROM "Lesson" WHERE "timetableId" = $3) AS lessons,
       (SELECT COUNT(*) FROM "Exam" WHERE "schoolId" = $1 AND id LIKE 'mock_exam_%') AS exams,
       (SELECT COUNT(*) FROM "Mark" WHERE "examId" LIKE 'mock_exam_%') AS marks,
       (SELECT COUNT(*) FROM "FeeStructure" WHERE "schoolId" = $1 AND id LIKE 'mock_fee_%') AS fee_structures,
       (SELECT COUNT(*) FROM "Charge" WHERE "schoolId" = $1 AND id LIKE 'mock_charge_%') AS charges,
       (SELECT COUNT(*) FROM "Payment" WHERE "schoolId" = $1 AND id LIKE 'mock_payment_%') AS payments,
       (SELECT COUNT(*) FROM "LedgerEntry" WHERE "schoolId" = $1 AND id LIKE 'mock_ledger_%') AS ledger_entries,
       (SELECT COUNT(*) FROM "Attendance" WHERE "schoolId" = $1 AND id LIKE 'mock_att_%') AS attendance_records,
       (SELECT COUNT(*) FROM "DisciplineRecord" WHERE "schoolId" = $1 AND id LIKE 'mock_discipline_%') AS discipline_records,
       (SELECT COUNT(*) FROM "LessonPlan" WHERE "schoolId" = $1 AND id LIKE 'mock_plan_%') AS lesson_plans,
       (SELECT COUNT(*) FROM "InventoryItem" WHERE "schoolId" = $1 AND id LIKE 'mock_inventory_%') AS inventory_items,
       (SELECT COUNT(*) FROM "ParentCommunication" WHERE "schoolId" = $1 AND id LIKE 'mock_comm_%') AS communications`,
    [school.id, SUBJECTS.map(([code]) => code), timetableId],
  );
  console.log("Mock data seeded for", school.name, `· term ${term.label} ${term.year} (timetable v${timetableVersion})`);
  console.log(summary.rows[0]);
} catch (error) {
  await q("ROLLBACK");
  console.error("Mock data seed failed:", error);
  process.exitCode = 1;
} finally {
  await client.end();
}
