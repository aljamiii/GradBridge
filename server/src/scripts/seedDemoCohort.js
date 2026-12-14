// Seed script: a synthetic demo cohort of 100 users, so the map, mentor
// search, insights and admin views look populated during a live demo.
//
//   cd server
//   node src/scripts/seedDemoCohort.js            create / refresh the cohort
//   node src/scripts/seedDemoCohort.js --remove   delete the cohort and everything it touched
//
// The cohort is SYNTHETIC and labelled as such:
//   • every email ends in @users.demo.gradbridge.dev (that domain is the marker
//     the --remove flag uses), and
//   • the submission and README state that demo data is synthetic.
// Do not present these accounts as real users or real traction.
//
// Mix: 50 students already abroad (opted in to the Network Map, spread over
// 9 countries), 40 students in Bangladesh still deciding, 10 approved mentors.
//
// Passwords follow the team's demo convention, first name + "12345"
// (e.g. nusrat12345), chosen so presenters can log in from memory. They are
// listed in ../demo-accounts.local.csv (git-ignored). Re-running rewrites it.
import "dotenv/config";
import mongoose from "mongoose";
import dns from "node:dns";
import { randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Connection from "../models/Connection.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Favorite from "../models/Favorite.js";
import Notification from "../models/Notification.js";
import Post from "../models/Post.js";

dns.setServers(["8.8.8.8", "1.1.1.1"]); // same DNS fix as config/db.js

const DOMAIN = "users.demo.gradbridge.dev";
const DOMAIN_RE = /@users\.demo\.gradbridge\.dev$/;
const CSV_PATH = fileURLToPath(new URL("../../../demo-accounts.local.csv", import.meta.url));

// ---------- remove mode ----------
async function removeCohort() {
  const ids = (await User.find({ email: DOMAIN_RE }).select("_id").lean()).map((u) => u._id);
  if (!ids.length) return console.log("Nothing to remove.");
  const convs = (await Conversation.find({ participants: { $in: ids } }).select("_id").lean()).map((c) => c._id);
  const results = {
    messages: (await Message.deleteMany({ $or: [{ conversation: { $in: convs } }, { sender: { $in: ids } }] })).deletedCount,
    conversations: (await Conversation.deleteMany({ _id: { $in: convs } })).deletedCount,
    bookings: (await Booking.deleteMany({ $or: [{ student: { $in: ids } }, { mentor: { $in: ids } }] })).deletedCount,
    connections: (await Connection.deleteMany({ $or: [{ requester: { $in: ids } }, { recipient: { $in: ids } }] })).deletedCount,
    favorites: (await Favorite.deleteMany({ user: { $in: ids } })).deletedCount,
    notifications: (await Notification.deleteMany({ $or: [{ user: { $in: ids } }, { actor: { $in: ids } }] })).deletedCount,
    posts: (await Post.deleteMany({ author: { $in: ids } })).deletedCount,
  };
  await Post.updateMany({}, {
    $pull: { upvotes: { $in: ids }, downvotes: { $in: ids }, ratings: { user: { $in: ids } }, comments: { author: { $in: ids } } },
  });
  results.users = (await User.deleteMany({ _id: { $in: ids } })).deletedCount;
  console.log("Removed:", results);
}

// ---------- data ----------
const pick = (arr) => arr[randomInt(arr.length)];
const between = (min, max, step = 1) => min + step * randomInt(Math.floor((max - min) / step) + 1);
const jitter = (n) => n + (randomInt(2001) - 1000) / 100000; // ±0.01° so pins don't stack

const FIRST_F = ["Nusrat", "Sadia", "Farhana", "Mehnaz", "Tasnim", "Sumaiya", "Raisa", "Anika", "Maliha", "Tahmina", "Nabila", "Fariha", "Lamia", "Jannatul", "Sharmin", "Afsana", "Tanzila", "Rafia", "Ishrat", "Mahjabin", "Sabrina", "Nowshin", "Zarin", "Labiba", "Ayesha", "Samia", "Rumana", "Faria", "Tanjila", "Nafisa"];
const FIRST_M = ["Fahim", "Tanvir", "Rakib", "Imran", "Sakib", "Arif", "Mahmud", "Rifat", "Shahriar", "Nafis", "Tahsin", "Asif", "Mehedi", "Rashed", "Zubair", "Ashik", "Fardin", "Sabbir", "Tamim", "Ridwan", "Abrar", "Junaid", "Nayeem", "Shakil", "Raihan", "Saif", "Tariq", "Emon", "Shafin", "Anik"];
const LAST = ["Rahman", "Ahmed", "Hossain", "Islam", "Chowdhury", "Hasan", "Akter", "Khan", "Sarkar", "Uddin", "Kabir", "Alam", "Haque", "Siddique", "Talukder", "Mahmud", "Karim", "Biswas", "Majumder", "Bhuiyan", "Sultana", "Mollah", "Mia", "Azad", "Faruque", "Rashid", "Saha", "Das", "Roy", "Paul"];

const BD_UNIS = ["BRAC University", "North South University", "University of Dhaka", "BUET", "Islamic University of Technology", "AIUB", "East West University", "Daffodil International University", "KUET", "CUET", "SUST", "RUET", "Independent University, Bangladesh", "AUST", "Jahangirnagar University", "United International University"];
const DEGREES = ["BSc in CSE", "BSc in CSE", "BSc in CSE", "BSc in EEE", "BSc in EEE", "BSc in Civil Engineering", "BSc in Mechanical Engineering", "BBA", "BBA in Finance", "BSc in Pharmacy", "BSc in Microbiology", "BSS in Economics", "BSc in Architecture", "BSc in Textile Engineering", "BSc in Statistics"];
const INTERESTS = ["Machine Learning", "Data Science", "Software Engineering", "Cybersecurity", "Renewable Energy", "Power Systems", "Structural Engineering", "Robotics", "Public Health", "Finance", "Supply Chain Management", "Biotechnology", "Urban Planning", "Development Economics", "Computer Vision", "Natural Language Processing", "VLSI Design", "Environmental Engineering"];
const SUBJECT_FOR = { "BSc in CSE": "Computer Science", "BSc in EEE": "Electrical Engineering", "BSc in Civil Engineering": "Civil Engineering", "BSc in Mechanical Engineering": "Mechanical Engineering", BBA: "Business Administration", "BBA in Finance": "Finance", "BSc in Pharmacy": "Pharmaceutical Sciences", "BSc in Microbiology": "Biotechnology", "BSS in Economics": "Economics", "BSc in Architecture": "Urban Planning", "BSc in Textile Engineering": "Materials Engineering", "BSc in Statistics": "Data Science" };
const HELP = ["visa", "housing", "funding", "part-time jobs", "admissions", "settling in"];

// Real campus coordinates; pins are jittered slightly.
const CAMPUSES = {
  Canada: [["Toronto", "University of Toronto", 43.6629, -79.3957], ["Waterloo", "University of Waterloo", 43.4723, -80.5449], ["Vancouver", "University of British Columbia", 49.2606, -123.246], ["Montreal", "McGill University", 45.5048, -73.5772], ["Ottawa", "University of Ottawa", 45.4231, -75.6831], ["Calgary", "University of Calgary", 51.0784, -114.1336], ["Saskatoon", "University of Saskatchewan", 52.1334, -106.6313], ["Windsor", "University of Windsor", 42.3043, -83.066]],
  "United States": [["Tempe", "Arizona State University", 33.4242, -111.9281], ["Richardson", "University of Texas at Dallas", 32.9858, -96.7501], ["College Station", "Texas A&M University", 30.6187, -96.3365], ["Houston", "University of Houston", 29.7199, -95.3422], ["New York", "New York University", 40.7295, -73.9965], ["West Lafayette", "Purdue University", 40.4237, -86.9212], ["Columbus", "Ohio State University", 40.0076, -83.03], ["Atlanta", "Georgia Institute of Technology", 33.7756, -84.3963]],
  "United Kingdom": [["London", "Queen Mary University of London", 51.5246, -0.0384], ["Manchester", "University of Manchester", 53.4668, -2.2339], ["Birmingham", "University of Birmingham", 52.4508, -1.9305], ["Glasgow", "University of Glasgow", 55.8721, -4.2882], ["Leeds", "University of Leeds", 53.8067, -1.555], ["Sheffield", "University of Sheffield", 53.3811, -1.4884], ["Coventry", "University of Warwick", 52.3793, -1.5615], ["Newcastle", "Newcastle University", 54.9799, -1.6146]],
  Germany: [["Berlin", "Technische Universität Berlin", 52.5125, 13.3269], ["Munich", "Technical University of Munich", 48.1497, 11.5679], ["Aachen", "RWTH Aachen University", 50.778, 6.0614], ["Dresden", "TU Dresden", 51.0277, 13.7268], ["Karlsruhe", "Karlsruhe Institute of Technology", 49.0094, 8.4122], ["Stuttgart", "University of Stuttgart", 48.7451, 9.1043], ["Chemnitz", "TU Chemnitz", 50.8136, 12.9293]],
  Australia: [["Melbourne", "Monash University", -37.9105, 145.1362], ["Sydney", "UNSW Sydney", -33.9173, 151.2313], ["Sydney", "University of Sydney", -33.8888, 151.1873], ["Brisbane", "University of Queensland", -27.4975, 153.0137], ["Adelaide", "University of Adelaide", -34.9206, 138.6044], ["Perth", "University of Western Australia", -31.9805, 115.817]],
  Malaysia: [["Kuala Lumpur", "University of Malaya", 3.1204, 101.6538], ["Johor Bahru", "Universiti Teknologi Malaysia", 1.5593, 103.6386], ["Serdang", "Universiti Putra Malaysia", 2.9997, 101.7072], ["Subang Jaya", "Monash University Malaysia", 3.064, 101.6006]],
  Japan: [["Tokyo", "Tokyo Institute of Technology", 35.605, 139.6836], ["Kyoto", "Kyoto University", 35.0262, 135.7808], ["Sendai", "Tohoku University", 38.254, 140.874], ["Osaka", "Osaka University", 34.8222, 135.5244]],
  Sweden: [["Stockholm", "KTH Royal Institute of Technology", 59.3498, 18.0707], ["Lund", "Lund University", 55.7119, 13.2034], ["Gothenburg", "Chalmers University of Technology", 57.6884, 11.9779], ["Uppsala", "Uppsala University", 59.8498, 17.631]],
  Netherlands: [["Delft", "TU Delft", 51.999, 4.373], ["Eindhoven", "Eindhoven University of Technology", 51.4485, 5.49], ["Enschede", "University of Twente", 52.2394, 6.8501], ["Amsterdam", "University of Amsterdam", 52.3557, 4.9551]],
};
// Roughly where Bangladeshi graduate students actually go.
const ABROAD_SPLIT = { Canada: 9, "United States": 9, "United Kingdom": 8, Germany: 7, Australia: 6, Malaysia: 4, Japan: 3, Sweden: 2, Netherlands: 2 };
const PREFERRED = ["Canada", "Canada", "Canada", "United States", "United States", "United Kingdom", "United Kingdom", "Germany", "Germany", "Australia", "Australia", "Malaysia", "Japan", "Sweden", "Netherlands"];

const usedEmails = new Set();
function person() {
  const female = randomInt(2) === 0;
  const first = pick(female ? FIRST_F : FIRST_M);
  const last = pick(LAST);
  let local = `${first}.${last}`.toLowerCase();
  for (let n = 2; usedEmails.has(local); n++) local = `${first}.${last}${n}`.toLowerCase();
  usedEmails.add(local);
  return { name: `${first} ${last}`, email: `${local}@${DOMAIN}` };
}

function englishTest() {
  const r = randomInt(100);
  if (r < 62) return { name: "IELTS", score: between(60, 80, 5) / 10 };
  if (r < 78) return { name: "TOEFL", score: between(84, 112) };
  if (r < 90) return { name: "Duolingo", score: between(105, 135, 5) };
  return { name: "None" };
}

function academicProfile() {
  const degree = pick(DEGREES);
  const research = randomInt(100) < 45;
  return {
    degree: `${degree}, ${pick(BD_UNIS)}`,
    cgpa: Math.min(4, between(275, 395, 5) / 100),
    englishTest: englishTest(),
    researchInterest: pick(INTERESTS),
    researchExperience: research
      ? { hasExperience: true, months: between(4, 24, 2), experienceType: pick(["Undergraduate thesis", "Research project", "Research assistant", "Laboratory research"]), publications: randomInt(100) < 30 ? between(1, 3) : 0 }
      : { hasExperience: false, months: 0, experienceType: "None", publications: 0 },
    _subject: SUBJECT_FOR[degree] ?? "Computer Science",
  };
}

function buildCohort() {
  const users = [];

  // 50 students already abroad, on the Network Map.
  for (const [country, count] of Object.entries(ABROAD_SPLIT)) {
    for (let i = 0; i < count; i++) {
      const [city, university, lat, lng] = CAMPUSES[country][i % CAMPUSES[country].length];
      const { _subject, ...profile } = academicProfile();
      const pLat = jitter(lat), pLng = jitter(lng);
      users.push({
        ...person(),
        role: "student",
        kind: `abroad: ${city}, ${country}`,
        studentProfile: {
          ...profile,
          preferredCountry: country,
          abroad: {
            optIn: true,
            city, country, university,
            degreeLevel: pick(["Masters", "Masters", "Masters", "PhD", "PhD", "Bachelors"]),
            subject: _subject,
            helpWith: [...new Set([pick(HELP), pick(HELP), pick(HELP)])].slice(0, 1 + randomInt(3)),
            lat: pLat, lng: pLng,
            location: { type: "Point", coordinates: [pLng, pLat] },
          },
        },
      });
    }
  }

  // 40 students in Bangladesh, still deciding.
  for (let i = 0; i < 40; i++) {
    const { _subject, ...profile } = academicProfile();
    users.push({
      ...person(),
      role: "student",
      kind: "student in Bangladesh",
      studentProfile: {
        ...profile,
        preferredCountry: pick(PREFERRED),
        budgetUSD: between(8000, 40000, 1000),
        weatherTolerance: pick(["prefer-warm", "prefer-cold", "no-preference", "no-preference"]),
        communityPriority: pick(["low", "medium", "medium", "high", "high"]),
      },
    });
  }

  // 10 approved mentors spread across destinations.
  const MENTOR_SPOTS = [["Canada", 0], ["Canada", 2], ["United States", 0], ["United States", 7], ["United Kingdom", 1], ["Germany", 1], ["Germany", 0], ["Australia", 0], ["Malaysia", 0], ["Sweden", 0]];
  const EXPERTISE = { Canada: "Canada visas", "United States": "US F-1 visas", "United Kingdom": "UK student visas", Germany: "Blocked account & German visas", Australia: "Australian student visas", Malaysia: "Malaysia EMGS process", Sweden: "Swedish residence permits" };
  for (const [country, idx] of MENTOR_SPOTS) {
    const [city, university] = CAMPUSES[country][idx];
    const field = pick(INTERESTS);
    users.push({
      ...person(),
      role: "mentor",
      kind: `mentor: ${university}`,
      mentorProfile: {
        qualification: `${pick(["MSc", "MSc", "PhD candidate", "PhD"])} at ${university}, ex-${pick(BD_UNIS)}`,
        university, country, city,
        expertise: [field, EXPERTISE[country], pick(["SOP review", "Scholarships", "Funding & assistantships", "CV review", "Interview prep"])],
        availability: pick(["Fridays 8-10pm BD time", "Weekends, 9-11pm BD time", "Saturdays 3-5pm BD time", "Weekday evenings, BD time"]),
        isVisible: true,
        verificationStatus: "approved",
      },
    });
  }
  return users;
}

// ---------- main ----------
await mongoose.connect(process.env.MONGO_URI);
console.log("Connected.");

if (process.argv.includes("--remove")) {
  await removeCohort();
} else {
  // Start from a clean cohort each run so the CSV always matches the database.
  await removeCohort();
  const cohort = buildCohort();
  const rows = [["name", "email", "password", "role", "who"]];
  for (const u of cohort) {
    const password = `${u.name.split(" ")[0].toLowerCase()}12345`;
    const { kind, ...doc } = u;
    await User.create({ ...doc, password });
    rows.push([u.name, u.email, password, u.role, kind]);
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n") + "\n";
  writeFileSync(CSV_PATH, csv);
  const count = (role) => cohort.filter((u) => u.role === role).length;
  console.log(`Created ${cohort.length} synthetic users (${count("student")} students, ${count("mentor")} mentors).`);
  console.log(`Credentials written to ${CSV_PATH} (git-ignored).`);
}

await mongoose.disconnect();
