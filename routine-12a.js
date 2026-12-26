// Class 12 'A'. To change the routine, edit ONLY this file.
const CLASS_INFO = {
  grade: "12",
  section: "A",
  page: "12a-routine.html",    // this class's page
  effectiveFrom: "2 Bhadra, 2083",
  homeUrl: "https://college.unish.info.np/",   // where "Back" goes
};

const TIMES = [
  ["6:20", "7:00"],
  ["7:00", "7:40"],
  ["7:40", "8:20"],
  ["8:40", "9:20"],
  ["9:20", "10:00"],
  ["10:00", "10:40"],
  ["10:40", "11:20"],
  ["11:20", "12:00"],
];

const SUBJECT_NAMES = {
  ENG: "English",
  PHY: "Physics",
  MATH: "Mathematics",
  CHE: "Chemistry",
  COM: "Computer Science",
  NEP: "Nepali",
  BIO: "Biology",
};

const ROUTINE = {
  Monday: [
    { subject: "MATH", teacher: "SL", type: "class" },
    { subject: "ENG", teacher: "RPD", type: "class" },
    { subject: "PHY", teacher: "DA", type: "class" },
    { subject: "BIO", teacher: "MS", type: "class" },
    { subject: "CHE-PHY Practical", teacher: "BN, DA", type: "practical" },
    { subject: "CHE-PHY Practical", teacher: "BN, DA", type: "practical" },
    { subject: "PHY", teacher: "TNK", type: "class" },
    null,
  ],
  Tuesday: [
    { subject: "PHY", teacher: "SK", type: "class" },
    { subject: "NEP", teacher: "HS", type: "class" },
    { subject: "MATH", teacher: "SL", type: "class" },
    { subject: "ENG", teacher: "JS", type: "class" },
    { subject: "BIO", teacher: "MS", type: "class" },
    { subject: "CHE", teacher: "BN", type: "class" },
    { subject: "PHY", teacher: "DA", type: "class" },
    null,
  ],
  Wednesday: [
    { subject: "MATH", teacher: "SL", type: "class" },
    { subject: "ENG", teacher: "RPD", type: "class" },
    { subject: "CHE", teacher: "New", type: "class" },
    { subject: "BIO", teacher: "GR", type: "class" },
    { subject: "CHE", teacher: "AT", type: "class" },
    { subject: "PHY", teacher: "TNK", type: "class" },
    { subject: "NEP", teacher: "HS", type: "class" },
    null,
  ],
  Thursday: [
    { subject: "CHE-BIO Practical", teacher: "BN, GR", type: "practical" },
    { subject: "CHE-BIO Practical", teacher: "BN, GR", type: "practical" },
    { subject: "MATH", teacher: "SL", type: "class" },
    { subject: "PHY", teacher: "TNK", type: "class" },
    { subject: "CHE", teacher: "AT", type: "class" },
    { subject: "NEP", teacher: "HS", type: "class" },
    { subject: "BIO", teacher: "MS", type: "class" },
    null,
  ],
  Friday: [
    { subject: "MATH", teacher: "SL", type: "class" },
    { subject: "BIO", teacher: "GR", type: "class" },
    { subject: "PHY-BIO Practical", teacher: "DA, BR", type: "practical" },
    { subject: "PHY-BIO Practical", teacher: "DA, BR", type: "practical" },
    { subject: "CHE", teacher: "AT", type: "class" },
    { subject: "ENG", teacher: "JS", type: "class" },
    { subject: "CHE", teacher: "BN", type: "class" },
    null,
  ],
};
