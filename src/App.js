import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { SUPABASE_URL, SUPABASE_KEY } from "./supabase";
import Tracker from "./Tracker";
import Colleges from "./Colleges";
import { PlusSheet, PlusLock, PlusTag, fetchPlan, isPlus } from "./Plus";
import { SESSION_KEY, clearSession, fromTokenResponse, loadMode, loadSession, refreshSession, returnUrl, saveMode, saveSession, secondsLeft, sessionFromLink, setNewPassword, signOutRemote, takeEmailLink, toUser } from "./session";

// ── Supabase Config: see src/supabase.js ──────────────────

const T = {
  navy:"#0B0E1A", navyMid:"#131729", navyLight:"#1C2138", navyBorder:"#252A42",
  cream:"#F2EDE4", creamDim:"#9B9488", creamFaint:"#4A4640",
  coral:"#E8593A", coralDim:"#E8593A22",
  sage:"#4A9B7F", sageDim:"#4A9B7F22",
  gold:"#D4A853", goldDim:"#D4A85322",
};

const SCHOLARSHIPS = [
  { id:1, name:"QuestBridge National College Match", org:"QuestBridge", amount:"Full ride — tuition, room & board", amountNum:999999, deadline:"Sep 30, 2026", url:"https://www.questbridge.org", noEssay:false, backgrounds:["all"], gpaMin:3.5, status:["high-school-senior"], description:"Full four-year scholarship to 55 top US colleges. For high-achieving, low-income students. Household income typically under $65K.", urgency:"high" },
  { id:2, name:"Dell Scholars Program", org:"Michael & Susan Dell Foundation", amount:"$20,000 + laptop + advising", amountNum:20000, deadline:"Dec 1, 2026", url:"https://www.dellscholars.org", noEssay:false, backgrounds:["all"], gpaMin:2.4, status:["high-school-senior"], description:"For first-gen, low-income students. Includes $20K, a laptop, Chegg credits, and ongoing support through graduation.", urgency:"high" },
  { id:3, name:"Gates Scholarship", org:"Bill & Melinda Gates Foundation", amount:"Covers full unmet need", amountNum:50000, deadline:"Sep 15, 2026", url:"https://www.thegatesscholarship.org", noEssay:false, backgrounds:["black","hispanic","asian","native-american"], gpaMin:3.3, status:["high-school-senior"], description:"For Pell-eligible minority students. Covers full cost of attendance minus other aid. One of the most generous in the US.", urgency:"high" },
  { id:4, name:"Coca-Cola First Generation Scholarship", org:"Coca-Cola Foundation & HACU", amount:"$5,000", amountNum:5000, deadline:"May 15, 2026", url:"https://hacu.net/programs/hacu-scholarship-program/", noEssay:false, backgrounds:["hispanic"], gpaMin:3.0, status:["high-school-senior","college-student"], description:"17 awards specifically for first-gen Hispanic students at HACU-member institutions. 3.0+ GPA required.", urgency:"high" },
  { id:5, name:"Jack Kent Cooke Transfer Scholarship", org:"Jack Kent Cooke Foundation", amount:"Up to $55,000/year", amountNum:55000, deadline:"Opens Aug 19, 2026", url:"https://www.jkcf.org/our-scholarships/undergraduate-transfer-scholarship/", noEssay:false, backgrounds:["all"], gpaMin:3.5, status:["community-college"], description:"For community college students transferring to a 4-year school. Up to $55K/year — one of the highest-value transfer scholarships.", urgency:"medium" },
  { id:6, name:"Coca-Cola Scholars Program", org:"Coca-Cola Scholars Foundation", amount:"$20,000", amountNum:20000, deadline:"Sep 30, 2026", url:"https://www.coca-colascholarsfoundation.org/apply/", noEssay:false, backgrounds:["all"], gpaMin:3.0, status:["high-school-senior"], description:"150 scholars selected each year. Achievement and leadership focused. One of the most prestigious high school scholarships in the US.", urgency:"high" },
  { id:7, name:"Niche $2,000 No-Essay Scholarship", org:"Niche", amount:"$2,000", amountNum:2000, deadline:"Monthly / Rolling", url:"https://www.niche.com/colleges/scholarships/no-essay-scholarship/", noEssay:true, backgrounds:["all"], gpaMin:0, status:["high-school-student","high-school-senior","college-student","community-college"], description:"Monthly drawing open to all students. No essay, no GPA requirement. Takes 2 minutes. Great for stacking quick applications.", urgency:"low" },
  { id:8, name:"Scholarships360 $10,000 No-Essay Scholarship", org:"Scholarships360", amount:"$10,000", amountNum:10000, deadline:"Jun 30, 2026", url:"https://scholarships360.org", noEssay:true, backgrounds:["all"], gpaMin:0, status:["high-school-student","high-school-senior","college-student","community-college"], description:"Open to all students including undocumented and international. No essay required.", urgency:"medium" },
  { id:9, name:"Kadzai Law First Generation Scholarship", org:"Kadzai Law Group", amount:"$2,500", amountNum:2500, deadline:"Sep 28, 2026", url:"https://www.kadzailawgroup.com/scholarship", noEssay:false, backgrounds:["all"], gpaMin:0, status:["college-student","community-college"], description:"Submit a 3–5 min video about your challenges and goals. No GPA minimum. First-gen students only.", urgency:"medium" },
  { id:10, name:"Hispanic Scholarship Fund", org:"HSF", amount:"$500–$5,000", amountNum:5000, deadline:"Feb 15, 2027", url:"https://www.hsf.net/scholarship", noEssay:false, backgrounds:["hispanic"], gpaMin:3.0, status:["high-school-senior","college-student","community-college"], description:"Open to all students of Hispanic heritage with 3.0+ GPA. One application, considered for multiple awards.", urgency:"medium" },
  { id:11, name:"UNCF General Scholarship", org:"United Negro College Fund", amount:"Up to $5,000", amountNum:5000, deadline:"Mar 31, 2026", url:"https://opportunities.uncf.org", noEssay:false, backgrounds:["black"], gpaMin:2.5, status:["college-student"], description:"One application matches you to multiple UNCF scholarships. Must attend one of 37 UNCF member HBCUs. 2.5+ GPA.", urgency:"high" },
  { id:12, name:"Taco Bell Live Más Scholarship", org:"Taco Bell Foundation", amount:"$5,000–$25,000", amountNum:25000, deadline:"Jan 6, 2027", url:"https://tacobellfoundation.org/live-mas-scholarship/", noEssay:false, backgrounds:["all"], gpaMin:2.4, status:["high-school-student","high-school-senior","college-student","community-college"], description:"Passion-based — submit a short video filmed on your phone. $14.5M awarded in 2026 to 1,000+ students. Ages 16–26.", urgency:"low" },
  { id:13, name:"Florida First Generation Matching Grant", org:"Florida Dept. of Education", amount:"Up to $1,491", amountNum:1491, deadline:"Aug 31, 2026", url:"https://www.floridastudentfinancialaidsg.org", noEssay:true, backgrounds:["all"], gpaMin:0, status:["college-student","community-college"], description:"For Florida residents who are first in their family to earn a bachelor's degree. Enrolled in a Florida state college. No essay.", urgency:"medium" },
  { id:14, name:"QuestBridge College Prep Scholars", org:"QuestBridge", amount:"Resources + college visit opportunities", amountNum:1000, deadline:"Mar 23, 2027", url:"https://www.questbridge.org/apply-to-college/programs/college-prep-scholars-program", noEssay:false, backgrounds:["all"], gpaMin:3.5, status:["high-school-student"], description:"For high school juniors with high achievement and financial need. Provides resources, college visits, and a head start on top applications.", urgency:"low" },
];

const SQ = [
  { id:"status", label:"Where are you right now?", options:[
    { value:"high-school-student", label:"High school (not senior yet)" },
    { value:"high-school-senior", label:"High school senior" },
    { value:"college-student", label:"Current college student" },
    { value:"community-college", label:"Community college (planning to transfer)" },
  ]},
  { id:"background", label:"Which backgrounds apply to you?", options:[
    { value:"all", label:"None of the below / prefer not to say" },
    { value:"hispanic", label:"Hispanic / Latino" },
    { value:"black", label:"Black / African American" },
    { value:"asian", label:"Asian / Pacific Islander" },
    { value:"native-american", label:"Native American / Indigenous" },
  ]},
  { id:"gpa", label:"What's your approximate GPA?", options:[
    { value:"4.0", label:"3.8 or higher" },
    { value:"3.5", label:"3.5 – 3.7" },
    { value:"3.0", label:"3.0 – 3.4" },
    { value:"2.5", label:"2.5 – 2.9" },
    { value:"2.0", label:"Under 2.5" },
  ]},
  { id:"essay", label:"How much effort can you put in?", options:[
    { value:"any", label:"I'll write essays — I want the best matches" },
    { value:"no-essay", label:"Quick applications only (no essay)" },
  ]},
];

const studentGuide = [
  { emoji:"📧", title:"Emailing a Professor", tag:"Communication", color:T.coral, steps:["Use your school email — not Gmail.",'Open with "Dear Professor [Last Name],"',"State your name and course section.","Ask one clear question.",'Close with "Thank you" and your full name.'], example:'Dear Professor Chen,\n\nMy name is Destiny Williams and I\'m in your BIO 201 lecture (TR 11am). I had a question about whether the lab report should follow APA or MLA format.\n\nThank you,\nDestiny Williams' },
  { emoji:"🏢", title:"Office Hours Explained", tag:"Campus Life", color:T.sage, steps:["Professors sit in their office waiting for you — no appointment needed.","You can ask anything: homework, career advice, rec letters.","Going makes professors remember you positively.","Most students never go. You will stand out immediately."], example:null },
  { emoji:"💰", title:"FAFSA Mistakes to Avoid", tag:"Financial Aid", color:T.gold, steps:["It doesn't auto-renew — refile every October.","Always use prior-prior year tax info.","Dropping below half-time kills your loan eligibility.","You can appeal your aid package — most students don't know this."], example:null },
  { emoji:"🎓", title:"What Academic Advisors Do", tag:"Academics", color:T.coral, steps:["They ensure you're taking the right classes to graduate.","They can waive requirements with good reason.","They know about scholarships you'll never find yourself.","See them every semester — not just in a crisis."], example:null },
  { emoji:"🤝", title:"Networking Without Cringe", tag:"Career", color:T.sage, steps:["It's just talking to people in fields you care about.","Start with professors — they know people.","Make a LinkedIn now, even if it's empty.",'"Informational interview" = 30-min coffee chat to learn. Most people say yes.'], example:null },
  { emoji:"📋", title:"Reading a Syllabus", tag:"Academics", color:T.gold, steps:["The syllabus is a contract — professors can't change grading mid-semester.","Find the late work policy immediately.","Mark every due date in your phone the first week.","Don't buy required materials until week 2."], example:null },
  { emoji:"💳", title:"Your .edu Email = Free Money", tag:"Free Perks", color:T.coral, steps:["Amazon Prime Student: 6 months FREE, then ~.49/mo — free 2-day shipping, Prime Video, Prime Gaming.","Microsoft Office 365: 100% free — Word, Excel, PowerPoint, Teams + 1TB OneDrive storage.","Google AI Suite: Free for 1 year — Gemini 2.5 Pro, NotebookLM, 2TB storage. Sign up before Oct 6.","Notion Plus: Free for students — organize notes, tasks, and schedules in one place.","Spotify + Hulu bundle: ~.99/mo (normally 0+). Verified through UNiDAYS.","GitHub Student Developer Pack: Free domain, Canva Pro, GitHub Copilot AI, 00 in cloud credits + 100 more tools. Needs student ID to verify.","Adobe Creative Cloud: 60%+ off (~0/mo) — Photoshop, Premiere Pro, Illustrator, and 20+ apps.","Autodesk: 50+ software downloads free for 1 year. Great for engineering or design majors.","Apple Education Store: Up to 10% off Macs/iPads. Back-to-school promo (through Sept) may include free AirPods.","Handshake: Free verified internship and job listings — sign up with your .edu email.","UNiDAYS and Student Beans: Unlock hundreds of brand discounts — Nike, ASOS, Samsung, and more."], example:"Most students never claim these. Amazon Prime + Microsoft Office + Spotify alone saves $300+ per year." },
];

const parentGuide = [
  { emoji:"💬", title:"How to Support Without Controlling", tag:"Relationship", color:T.sage, steps:["Ask 'How can I help?' rather than offering unsolicited advice.","Let them make mistakes — that's how college teaches.","Avoid comparing their path to yours or others'.","Celebrate small wins out loud."], example:null },
  { emoji:"💵", title:"Understanding Financial Aid Letters", tag:"Financial Aid", color:T.coral, steps:["'Cost of Attendance' includes tuition, housing, food, and fees.","Grants and scholarships = free money. Loans = debt.","Work-Study must be earned through a campus job — it's not a check.","You can appeal the package if circumstances changed."], example:null },
  { emoji:"📞", title:"When to Step In vs. Step Back", tag:"Relationship", color:T.gold, steps:["Step back: grades, social decisions, roommate conflicts.","Step in: mental health crisis, financial emergency, academic dismissal.","FERPA means the school cannot discuss grades with you without written consent.","Your student is learning to advocate for themselves — that's the goal."], example:null },
  { emoji:"🧠", title:"Signs Your Student Is Struggling", tag:"Wellbeing", color:T.sage, steps:["Withdrawing from family contact more than usual.","Missing classes or losing financial aid.","Expressing feeling like they don't belong.","Sudden changes in mood, sleep, or appetite — connect them to campus counseling."], example:null },
  { emoji:"🗓️", title:"Key Dates Parents Should Know", tag:"Financial Aid", color:T.coral, steps:["October 1: FAFSA opens — file early, aid is first-come.","November–February: Scholarship season.","March: Midterm grades — good check-in moment.","May: Tuition bills for fall arrive."], example:null },
];

const COLLEGES = [
  { id:110662, name:"UCLA", full:"University of California, Los Angeles", deadlines:[{date:"Nov 30",title:"UC Application Opens",cat:"Applications",urgency:"high"},{date:"Jan 31",title:"UC Application Deadline",cat:"Applications",urgency:"high"},{date:"Mar 1",title:"FAFSA/Dream Act Priority Deadline",cat:"Financial Aid",urgency:"high"},{date:"Apr 1",title:"Admission Decisions Released",cat:"Admissions",urgency:"medium"},{date:"May 1",title:"Enrollment Commitment Deadline",cat:"Admissions",urgency:"high"}]},
  { id:193900, name:"NYU", full:"New York University", deadlines:[{date:"Nov 1",title:"Early Decision I Deadline",cat:"Applications",urgency:"high"},{date:"Jan 1",title:"Regular Decision Deadline",cat:"Applications",urgency:"high"},{date:"Feb 15",title:"FAFSA Priority Deadline",cat:"Financial Aid",urgency:"high"},{date:"Apr 1",title:"Admission Decisions",cat:"Admissions",urgency:"medium"},{date:"May 1",title:"Enrollment Deadline",cat:"Admissions",urgency:"high"}]},
  { id:228778, name:"UT Austin", full:"University of Texas at Austin", deadlines:[{date:"Dec 1",title:"Priority Application Deadline",cat:"Applications",urgency:"high"},{date:"Jan 15",title:"FAFSA Priority Deadline",cat:"Financial Aid",urgency:"high"},{date:"Feb 1",title:"Regular Application Deadline",cat:"Applications",urgency:"medium"},{date:"Mar 15",title:"Admission Decisions",cat:"Admissions",urgency:"medium"},{date:"May 1",title:"Enrollment Commitment",cat:"Admissions",urgency:"high"}]},
  { id:134097, name:"Florida State", full:"Florida State University", deadlines:[{date:"Nov 1",title:"Early Action Deadline",cat:"Applications",urgency:"high"},{date:"Jan 15",title:"FAFSA Priority Deadline",cat:"Financial Aid",urgency:"high"},{date:"Feb 1",title:"Regular Decision Deadline",cat:"Applications",urgency:"medium"},{date:"Mar 1",title:"Scholarship Application Deadline",cat:"Scholarships",urgency:"high"},{date:"May 1",title:"Enrollment Commitment",cat:"Admissions",urgency:"high"}]},
  { id:131520, name:"Howard University", full:"Howard University", deadlines:[{date:"Nov 1",title:"Early Action Deadline",cat:"Applications",urgency:"high"},{date:"Feb 1",title:"Regular Decision Deadline",cat:"Applications",urgency:"medium"},{date:"Feb 15",title:"FAFSA Priority Deadline",cat:"Financial Aid",urgency:"high"},{date:"Mar 1",title:"Scholarship Deadline",cat:"Scholarships",urgency:"high"},{date:"May 1",title:"Enrollment Commitment",cat:"Admissions",urgency:"high"}]},
  { id:170976, name:"Michigan", full:"University of Michigan", deadlines:[{date:"Nov 1",title:"Early Action Deadline",cat:"Applications",urgency:"high"},{date:"Feb 1",title:"Regular Decision Deadline",cat:"Applications",urgency:"medium"},{date:"Apr 1",title:"FAFSA Deadline",cat:"Financial Aid",urgency:"high"},{date:"Apr 15",title:"Admission Decisions",cat:"Admissions",urgency:"medium"},{date:"May 1",title:"Enrollment Commitment",cat:"Admissions",urgency:"high"}]},
  { name:"Community College", full:"Your Community College", deadlines:[{date:"Oct 1",title:"FAFSA Opens — File Now",cat:"Financial Aid",urgency:"high"},{date:"Nov 15",title:"Spring Enrollment Opens",cat:"Enrollment",urgency:"medium"},{date:"Jan 15",title:"FAFSA Priority Deadline (most states)",cat:"Financial Aid",urgency:"high"},{date:"Mar 1",title:"Summer/Fall Enrollment Opens",cat:"Enrollment",urgency:"medium"},{date:"Apr 15",title:"Financial Aid Award Letters Arrive",cat:"Financial Aid",urgency:"medium"}]},
];

const anonQuestions = [
  { q:"Is it embarrassing to go to the tutoring center?", a:"No. Smart students use every free resource. The tutoring center exists because everyone needs it.", votes:142 },
  { q:"Can I really negotiate my financial aid?", a:"Yes. Email the financial aid office with a competing offer or changed family circumstances. It works more often than you'd think.", votes:98 },
  { q:"What if I fail a class?", a:"Talk to your advisor immediately. Retaking or academic forgiveness may be options. Don't disappear — that makes it worse.", votes:87 },
  { q:"Do I have to pick a major right away?", a:"Most schools give you until sophomore year. 'Undecided' is a real, valid option.", votes:76 },
];

const UC = (u) => u==="high" ? T.coral : u==="medium" ? T.gold : T.sage;

// ── Auth Modal ─────────────────────────────────────────────────
// Shown after a student opens the "reset password" link from their email.
function NewPasswordModal({ onSave, onSkip }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setError("");
    if (pw.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (pw !== pw2) { setError("The two passwords don't match."); return; }
    setSaving(true);
    const problem = await onSave(pw);
    setSaving(false);
    if (problem) setError(problem);
  };
  const input = { background:T.navyLight, border:`1px solid ${T.navyBorder}`, borderRadius:12, color:T.cream, fontFamily:"'DM Sans',sans-serif", fontSize:14, padding:"13px 16px", outline:"none", width:"100%", boxSizing:"border-box", marginBottom:12 };
  return (
    <div role="dialog" aria-label="Choose a new password" style={{ position:"fixed", inset:0, zIndex:1000, display:"flex", alignItems:"flex-end", justifyContent:"center", background:"rgba(0,0,0,0.7)", backdropFilter:"blur(6px)" }}>
      <div style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:"24px 24px 0 0", width:"100%", maxWidth:430, padding:"28px 24px 40px", animation:"slideUp 0.35s ease" }}>
        <div style={{ width:40, height:4, background:T.navyBorder, borderRadius:2, margin:"0 auto 24px" }} />
        <div style={{ textAlign:"center", marginBottom:24 }}>
          <div style={{ fontFamily:"'Playfair Display',serif", fontSize:24, color:T.cream, marginBottom:6 }}>Choose a new password</div>
          <div style={{ color:T.creamDim, fontSize:13, lineHeight:1.6 }}>You're logged in. Pick a new password for next time.</div>
        </div>
        <input placeholder="New password" aria-label="New password" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} style={input} />
        <input placeholder="Type it again" aria-label="Type the new password again" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} onKeyDown={e => e.key === "Enter" && save()} style={{ ...input, marginBottom:16 }} />
        {error && <div style={{ color:T.coral, fontSize:13, marginBottom:12, textAlign:"center", lineHeight:1.5 }}>{error}</div>}
        <button onClick={save} disabled={saving} style={{ background:T.coral, color:"#fff", border:"none", borderRadius:14, padding:"15px 24px", fontSize:15, fontWeight:600, cursor:"pointer", width:"100%", fontFamily:"'DM Sans',sans-serif", opacity:saving?0.6:1, marginBottom:12 }}>
          {saving ? "Saving..." : "Save new password"}
        </button>
        <button onClick={onSkip} style={{ background:"none", border:"none", color:T.creamDim, fontSize:13, cursor:"pointer", width:"100%", padding:"8px", fontFamily:"'DM Sans',sans-serif" }}>
          Not now
        </button>
      </div>
    </div>
  );
}

function AuthModal({ authMode, setAuthMode, authEmail, setAuthEmail, authPassword, setAuthPassword, authName, setAuthName, authError, authLoading, handleAuth, handleForgotPassword, onContinueAsGuest, accent, isHardGate }) {
  if (authMode === "forgot") {
    return (
      <div style={{ position:"fixed", inset:0, zIndex:999, display:"flex", alignItems:"flex-end", justifyContent:"center", background:"rgba(0,0,0,0.7)", backdropFilter:"blur(6px)" }}>
        <div style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:"24px 24px 0 0", width:"100%", maxWidth:430, padding:"28px 24px 40px", animation:"slideUp 0.35s ease" }}>
          <div style={{ width:40, height:4, background:T.navyBorder, borderRadius:2, margin:"0 auto 24px" }} />
          <div style={{ textAlign:"center", marginBottom:24 }}>
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:24, color:T.cream, marginBottom:6 }}>Reset your password</div>
            <div style={{ color:T.creamDim, fontSize:13, lineHeight:1.6 }}>Enter your email and we'll send you a reset link.</div>
          </div>
          <input placeholder="Email address" value={authEmail} onChange={e => setAuthEmail(e.target.value)} type="email" style={{ background:T.navyLight, border:`1px solid ${T.navyBorder}`, borderRadius:12, color:T.cream, fontFamily:"'DM Sans',sans-serif", fontSize:14, padding:"13px 16px", outline:"none", width:"100%", boxSizing:"border-box", marginBottom:16 }} />
          {authError && (
            <div style={{ color: authError.startsWith("Reset link") ? T.sage : T.coral, fontSize:13, marginBottom:12, textAlign:"center", lineHeight:1.5 }}>{authError}</div>
          )}
          <button onClick={handleForgotPassword} disabled={authLoading} style={{ background:accent, color:"#fff", border:"none", borderRadius:14, padding:"15px 24px", fontSize:15, fontWeight:600, cursor:"pointer", width:"100%", fontFamily:"'DM Sans',sans-serif", opacity:authLoading?0.6:1, marginBottom:12 }}>
            {authLoading ? "Sending..." : "Send Reset Link"}
          </button>
          <button onClick={() => setAuthMode("login")} style={{ background:"none", border:"none", color:T.creamDim, fontSize:13, cursor:"pointer", width:"100%", padding:"8px", fontFamily:"'DM Sans',sans-serif" }}>
            ← Back to log in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position:"fixed", inset:0, zIndex:999, display:"flex", alignItems:"flex-end", justifyContent:"center", background:"rgba(0,0,0,0.7)", backdropFilter:"blur(6px)" }}>
      <div style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:"24px 24px 0 0", width:"100%", maxWidth:430, padding:"28px 24px 40px", animation:"slideUp 0.35s ease" }}>
        {/* Handle bar */}
        <div style={{ width:40, height:4, background:T.navyBorder, borderRadius:2, margin:"0 auto 24px" }} />

        {/* Header */}
        <div style={{ textAlign:"center", marginBottom:24 }}>
          <div style={{ fontFamily:"'Playfair Display',serif", fontSize:24, color:T.cream, marginBottom:6 }}>
            {isHardGate ? "You've seen a preview 👀" : "Create your account"}
          </div>
          <div style={{ color:T.creamDim, fontSize:13, lineHeight:1.6 }}>
            {isHardGate
              ? "Sign up free to unlock everything — scholarships, college deadlines, and more."
              : "Save your progress and get personalized matches."}
          </div>
        </div>

        {/* Toggle */}
        <div style={{ display:"flex", background:T.navyLight, borderRadius:12, padding:4, marginBottom:20 }}>
          {["signup","login"].map(m => (
            <button key={m} onClick={() => setAuthMode(m)} style={{ flex:1, background:authMode===m ? accent : "none", border:"none", borderRadius:9, padding:"9px", fontSize:13, fontWeight:600, color:authMode===m?"#fff":T.creamDim, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", transition:"all 0.2s" }}>
              {m==="signup" ? "Sign Up" : "Log In"}
            </button>
          ))}
        </div>

        {/* Fields */}
        <div style={{ display:"flex", flexDirection:"column", gap:12, marginBottom:8 }}>
          {authMode==="signup" && (
            <input placeholder="Your first name" value={authName} onChange={e => setAuthName(e.target.value)} style={{ background:T.navyLight, border:`1px solid ${T.navyBorder}`, borderRadius:12, color:T.cream, fontFamily:"'DM Sans',sans-serif", fontSize:14, padding:"13px 16px", outline:"none", width:"100%", boxSizing:"border-box" }} />
          )}
          <input placeholder="Email address" value={authEmail} onChange={e => setAuthEmail(e.target.value)} type="email" style={{ background:T.navyLight, border:`1px solid ${T.navyBorder}`, borderRadius:12, color:T.cream, fontFamily:"'DM Sans',sans-serif", fontSize:14, padding:"13px 16px", outline:"none", width:"100%", boxSizing:"border-box" }} />
          <input placeholder="Password (6+ characters)" value={authPassword} onChange={e => setAuthPassword(e.target.value)} type="password" style={{ background:T.navyLight, border:`1px solid ${T.navyBorder}`, borderRadius:12, color:T.cream, fontFamily:"'DM Sans',sans-serif", fontSize:14, padding:"13px 16px", outline:"none", width:"100%", boxSizing:"border-box" }} />
        </div>

        {authMode==="login" && (
          <div style={{ textAlign:"right", marginBottom:16 }}>
            <button onClick={() => setAuthMode("forgot")} style={{ background:"none", border:"none", color:T.creamDim, fontSize:12, cursor:"pointer", fontFamily:"'DM Sans',sans-serif", padding:0 }}>
              Forgot password?
            </button>
          </div>
        )}
        {authMode==="signup" && <div style={{ marginBottom:16 }} />}

        {authError && (
          <div style={{ color: authError.startsWith("Account created") ? T.sage : T.coral, fontSize:13, marginBottom:12, textAlign:"center", lineHeight:1.5 }}>
            {authError}
          </div>
        )}

        <button onClick={handleAuth} disabled={authLoading} style={{ background:accent, color:"#fff", border:"none", borderRadius:14, padding:"15px 24px", fontSize:15, fontWeight:600, cursor:"pointer", width:"100%", fontFamily:"'DM Sans',sans-serif", opacity:authLoading?0.6:1, marginBottom:12 }}>
          {authLoading ? "Just a moment..." : authMode==="signup" ? "Create Free Account" : "Log In"}
        </button>

        {/* Continue as guest — only if not hard gate */}
        {!isHardGate && onContinueAsGuest && (
          <button onClick={onContinueAsGuest} style={{ background:"none", border:"none", color:T.creamDim, fontSize:13, cursor:"pointer", width:"100%", padding:"8px", fontFamily:"'DM Sans',sans-serif" }}>
            Keep exploring as guest →
          </button>
        )}

        {isHardGate && (
          <div style={{ textAlign:"center", color:T.creamFaint, fontSize:12 }}>Free forever. No credit card needed.</div>
        )}
      </div>
    </div>
  );
}

// ── Scholarship Results ────────────────────────────────────────
function ScholarshipResults({ results, expandedSch, setExpandedSch, onReset, accent, savedScholarships, toggleSaveScholarship, user, onRequireAuth }) {
  return (
    <div className="slide">
      <button onClick={onReset} style={{ background:"none", border:"none", color:accent, cursor:"pointer", fontSize:13, marginBottom:18, padding:0 }}>← Start Over</button>
      <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, marginBottom:4 }}>Your Matches</div>
      <div style={{ color:T.creamDim, fontSize:13, marginBottom:24 }}>{results.length} scholarships matched your profile</div>
      {results.length===0 && (
        <div style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:18, padding:24, textAlign:"center" }}>
          <div style={{ fontSize:32, marginBottom:12 }}>🔍</div>
          <div style={{ color:T.creamDim, fontSize:14 }}>No exact matches. Go back and select "any" for the essay question to see more.</div>
        </div>
      )}
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        {results.map((s,i) => {
          const isSaved = savedScholarships.includes(s.id);
          return (
          <div key={s.id} style={{ background:T.navyMid, border:`1px solid ${expandedSch===s.id?`${UC(s.urgency)}50`:T.navyBorder}`, borderRadius:18, overflow:"hidden", animation:`slideUp 0.35s ease ${i*0.06}s forwards`, opacity:0, position:"relative" }}>
            <button onClick={() => { if (!user) { onRequireAuth(); return; } toggleSaveScholarship(s.id); }} style={{ position:"absolute", top:14, right:14, background:"none", border:"none", cursor:"pointer", fontSize:20, zIndex:2, lineHeight:1 }} title={isSaved ? "Remove bookmark" : "Save scholarship"}>
              {isSaved ? "⭐" : "☆"}
            </button>
            <button onClick={() => setExpandedSch(expandedSch===s.id?null:s.id)} style={{ background:"none", border:"none", width:"100%", padding:"18px", cursor:"pointer", textAlign:"left" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}>
                <div style={{ flex:1, paddingRight:36 }}>
                  <div style={{ color:T.cream, fontSize:15, fontWeight:600, lineHeight:1.4, marginBottom:5 }}>{s.name}</div>
                  <div style={{ color:T.creamDim, fontSize:12, marginBottom:8 }}>{s.org}</div>
                  <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                    <span style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:`${UC(s.urgency)}18`, color:UC(s.urgency) }}>{s.deadline}</span>
                    {s.noEssay && <span style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:`${T.sage}18`, color:T.sage }}>No Essay</span>}
                  </div>
                </div>
                <div style={{ textAlign:"right", flexShrink:0, paddingTop:2 }}>
                  <div style={{ fontFamily:"'Playfair Display',serif", fontSize:16, color:UC(s.urgency), lineHeight:1.2 }}>{s.amount}</div>
                  <div style={{ color:T.creamFaint, fontSize:16, marginTop:6 }}>{expandedSch===s.id?"↑":"↓"}</div>
                </div>
              </div>
            </button>
            {expandedSch===s.id && (
              <div style={{ padding:"0 18px 18px", borderTop:`1px solid ${T.navyBorder}`, paddingTop:16 }}>
                <div style={{ fontSize:14, color:T.creamDim, lineHeight:1.7, marginBottom:14 }}>{s.description}</div>
                <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:16 }}>
                  {s.gpaMin>0 ? <span style={{ fontSize:10, fontWeight:600, textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:T.navyLight, color:T.creamDim }}>GPA {s.gpaMin}+</span> : <span style={{ fontSize:10, fontWeight:600, textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:`${T.sage}15`, color:T.sage }}>No GPA minimum</span>}
                  {s.noEssay ? <span style={{ fontSize:10, fontWeight:600, textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:`${T.sage}15`, color:T.sage }}>No essay needed</span> : <span style={{ fontSize:10, fontWeight:600, textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:T.navyLight, color:T.creamDim }}>Essay required</span>}
                </div>
                <a href={s.url} target="_blank" rel="noopener noreferrer" style={{ display:"block", background:UC(s.urgency), color:"#fff", borderRadius:12, padding:"13px 18px", textAlign:"center", textDecoration:"none", fontSize:14, fontWeight:600 }}>
                  Apply Now →
                </a>
              </div>
            )}
          </div>
          );
        })}
      </div>
      {results.length>0 && (
        <div style={{ marginTop:20, background:T.navyLight, borderRadius:14, padding:16, fontSize:13, color:T.creamDim, lineHeight:1.6 }}>
          {user
            ? <>💡 <strong style={{color:T.cream}}>Tip:</strong> Tap ☆ to save a scholarship — it'll be here next time you log in.</>
            : <>💡 <strong style={{color:T.cream}}>Tip:</strong> Sign up to save scholarships and come back to them anytime.</>}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
export default function App() {

  // ── Auth ───────────────────────────────────────────────────
  // The login is saved on this device so a reload doesn't log the student out,
  // and renewed shortly before it expires (see src/session.js).
  // A link from a Supabase email (confirm email / reset password) brings its own login.
  const [emailLink] = useState(() => takeEmailLink());
  const linkPending = useRef(!!emailLink?.data);
  const [session, setSession] = useState(() => loadSession());
  const [authReady, setAuthReady] = useState(() => { const s = loadSession(); return !linkPending.current && (!s || secondsLeft(s) > 60); });
  const user = useMemo(() => toUser(session), [session]);
  const startSession = (s) => { saveSession(s); setSession(s); };
  const endSession = () => { signOutRemote(session); clearSession(); setSession(null); };

  useEffect(() => {
    if (!session) { if (!linkPending.current) setAuthReady(true); return; }
    let alive = true;
    let timer;
    const renew = async () => {
      clearTimeout(timer);
      // Another tab may have renewed already; use its login instead of renewing twice.
      const stored = loadSession();
      if (stored && stored.refresh_token !== session.refresh_token && secondsLeft(stored) > 60) {
        if (alive) { setSession(stored); setAuthReady(true); }
        return;
      }
      try {
        const next = await refreshSession(session);
        if (!alive) return;
        if (next) { saveSession(next); setSession(next); }
        else { clearSession(); setSession(null); }   // login no longer valid
      } catch {
        if (alive) timer = setTimeout(renew, 30000); // offline: try again soon
      } finally {
        if (alive) setAuthReady(true);
      }
    };
    const left = secondsLeft(session);
    if (left <= 60) renew();
    else { setAuthReady(true); timer = setTimeout(renew, (left - 60) * 1000); }
    // Phones pause timers in the background, so check again when the app comes back.
    const onWake = () => { if (document.visibilityState === "visible" && secondsLeft(session) <= 60) renew(); };
    document.addEventListener("visibilitychange", onWake);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener("visibilitychange", onWake); };
  }, [session]);

  // Keep tabs in step: logging in or out in one tab does the same in the others.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === SESSION_KEY) setSession(loadSession()); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const [showAuth, setShowAuth] = useState(false);
  const [isHardGate, setIsHardGate] = useState(false);
  const [authMode, setAuthMode] = useState("signup");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [clicks, setClicks] = useState(0);
  const FREE_CLICKS = 4;
  const [askNewPassword, setAskNewPassword] = useState(false);
  const [notice, setNotice] = useState("");

  // Handle the email link once, when the app opens.
  useEffect(() => {
    if (!emailLink) return;
    const showLogin = (message) => { setAuthMode(emailLink.type === "recovery" ? "forgot" : "login"); setAuthError(message); setIsHardGate(false); setShowAuth(true); };
    if (emailLink.error) { showLogin(emailLink.error); return; }
    sessionFromLink(emailLink.data)
      .then((s) => {
        saveSession(s); setSession(s); setClicks(0);
        if (emailLink.type === "recovery") setAskNewPassword(true);
        else setNotice("✅ Your email is confirmed and you're logged in.");
      })
      .catch(() => showLogin("That email link didn't work. Please try again."))
      .finally(() => { linkPending.current = false; setAuthReady(true); });
  }, [emailLink]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const saveNewPassword = async (pw) => {
    const problem = await setNewPassword(session, pw);
    if (!problem) { setAskNewPassword(false); setNotice("✅ New password saved."); }
    return problem;
  };

  const gate = (fn) => () => {
    if (user) { fn(); return; }
    const next = clicks + 1;
    setClicks(next);
    if (next >= FREE_CLICKS) {
      setIsHardGate(true);
      setShowAuth(true);
      return;
    }
    fn();
  };

  const handleAuth = async () => {
    setAuthError("");
    if (authMode==="signup" && !authName.trim()) { setAuthError("Please enter your name."); return; }
    if (!authEmail.includes("@")) { setAuthError("Please enter a valid email."); return; }
    if (authPassword.length < 6) { setAuthError("Password must be at least 6 characters."); return; }
    setAuthLoading(true);

    try {
      if (authMode === "signup") {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(returnUrl())}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY },
          body: JSON.stringify({
            email: authEmail,
            password: authPassword,
            data: { name: authName.trim() },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.msg || data.error_description || "Couldn't create account. Try a different email.");
          setAuthLoading(false);
          return;
        }
        if (data.access_token) {
          // Email confirmation disabled — logged in immediately
          startSession(fromTokenResponse(data, authName));
          setShowAuth(false);
          setIsHardGate(false);
          setClicks(0);
        } else {
          // Email confirmation required
          setAuthError("");
          setAuthMode("login");
          setAuthError("Account created! Check your email to confirm, then log in.");
        }
      } else {
        // LOGIN
        const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY },
          body: JSON.stringify({ email: authEmail, password: authPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error_description || data.msg || "Invalid email or password.");
          setAuthLoading(false);
          return;
        }
        startSession(fromTokenResponse(data, authEmail.split("@")[0]));
        setShowAuth(false);
        setIsHardGate(false);
        setClicks(0);
      }
    } catch (err) {
      setAuthError("Connection error. Please try again.");
    }
    setAuthLoading(false);
  };

  const handleForgotPassword = async () => {
    setAuthError("");
    if (!authEmail.includes("@")) { setAuthError("Please enter a valid email."); return; }
    setAuthLoading(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(returnUrl())}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY },
        body: JSON.stringify({ email: authEmail }),
      });
      let data = null;
      try { data = await res.json(); } catch { /* empty body is fine on success */ }
      if (res.ok) {
        setAuthError("Reset link sent! Check your email.");
      } else {
        setAuthError(
          (data && (data.msg || data.error_description || data.error)) ||
          `Couldn't send reset link (error ${res.status}).`
        );
      }
    } catch (err) {
      setAuthError(`Connection error: ${err.message || "couldn't reach server"}.`);
    }
    setAuthLoading(false);
  };

  const handleContinueAsGuest = () => {
    setShowAuth(false);
    setIsHardGate(false);
    setClicks(FREE_CLICKS - 2); // give 2 more clicks
  };

  // ── App state ──────────────────────────────────────────────
  const [mode, setModeState] = useState(() => loadMode());
  const setMode = (m) => { saveMode(m); setModeState(m); };
  const [screen, setScreen] = useState("home");
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [decodeText, setDecodeText] = useState("");
  const [decodeResult, setDecodeResult] = useState("");
  const [decoding, setDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState(null);   // { text, upgrade }
  const [decodeLeft, setDecodeLeft] = useState(null);     // { remaining, limit, plus }
  const [votes, setVotes] = useState({});
  const [schStep, setSchStep] = useState(0);
  const [schAnswers, setSchAnswers] = useState({});
  const [expandedSch, setExpandedSch] = useState(null);
  const [savedScholarships, setSavedScholarships] = useState([]);

  // ── FirstGen Plus subscription ─────────────────────────────
  const [plan, setPlan] = useState(null);          // null = not loaded yet
  const [showPlus, setShowPlus] = useState(false);
  const checkoutPending = useRef(false);
  const plus = isPlus(plan);

  const refreshPlan = useCallback(() => {
    if (!user?.token) { setPlan(null); return Promise.resolve(null); }
    return fetchPlan(user.token).then((p) => { setPlan(p); return p; }).catch(() => null);
  }, [user?.token]);

  useEffect(() => { refreshPlan(); }, [refreshPlan]);

  // Checkout happens in another tab. When the student comes back, check again
  // (a few times, since Stripe can take a moment to tell us).
  useEffect(() => {
    if (!user?.token) return;
    let timer;
    const onBack = () => {
      if (document.visibilityState !== "visible") return;
      let tries = checkoutPending.current ? 6 : 1;
      const check = () => refreshPlan().then((p) => {
        if (isPlus(p)) { checkoutPending.current = false; return; }
        if (--tries > 0) timer = setTimeout(check, 2500);
      });
      clearTimeout(timer);
      check();
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", onBack); window.removeEventListener("focus", onBack); };
  }, [user?.token, refreshPlan]);

  const openPlus = () => setShowPlus(true);

  // Load saved scholarships + quiz answers from Supabase on login
  useEffect(() => {
    if (!user?.token) { setSavedScholarships([]); return; }

    // Load saved scholarship bookmarks
    fetch(`${SUPABASE_URL}/rest/v1/saved_scholarships?select=scholarship_id&user_id=eq.${user.id}`, {
      headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${user.token}` },
    })
      .then(r => r.ok ? r.json() : [])
      .then(rows => setSavedScholarships(rows.map(r => r.scholarship_id)))
      .catch(() => {});

    // Load saved quiz answers
    fetch(`${SUPABASE_URL}/rest/v1/quiz_answers?select=answers&user_id=eq.${user.id}`, {
      headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${user.token}` },
    })
      .then(r => r.ok ? r.json() : [])
      .then(rows => {
        if (rows[0]?.answers) {
          setSchAnswers(rows[0].answers);
          setSchStep(SQ.length + 1); // jump straight to results
        }
      })
      .catch(() => {});
  }, [user?.id, user?.token]);

  const toggleSaveScholarship = async (scholarshipId) => {
    if (!user?.token) return;
    const isSaved = savedScholarships.includes(scholarshipId);
    if (isSaved) {
      setSavedScholarships(prev => prev.filter(id => id !== scholarshipId));
      fetch(`${SUPABASE_URL}/rest/v1/saved_scholarships?user_id=eq.${user.id}&scholarship_id=eq.${scholarshipId}`, {
        method: "DELETE",
        headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${user.token}` },
      }).catch(() => {});
    } else {
      setSavedScholarships(prev => [...prev, scholarshipId]);
      fetch(`${SUPABASE_URL}/rest/v1/saved_scholarships`, {
        method: "POST",
        headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${user.token}`, "Content-Type": "application/json", "Prefer": "return=minimal" },
        body: JSON.stringify({ user_id: user.id, scholarship_id: scholarshipId }),
      }).catch(() => {});
    }
  };

  const saveQuizAnswers = async (answers) => {
    if (!user?.token) return;
    fetch(`${SUPABASE_URL}/rest/v1/quiz_answers`, {
      method: "POST",
      headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${user.token}`, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: user.id, answers }),
    }).catch(() => {});
  };

  const accent = mode==="parent" ? T.sage : T.coral;
  const accentDim = mode==="parent" ? T.sageDim : T.coralDim;
  const guide = mode==="parent" ? parentGuide : studentGuide;


  // Decode a Letter goes through our decode-letter server function, which holds the
  // AI key and the daily limit (free accounts get a few per day, Plus gets more).
  const handleDecode = async () => {
    if (!decodeText.trim()) return;
    setDecodeError(null); setDecodeResult("");
    if (!user) {
      setDecodeError({ text:"Create a free account to decode letters. It only takes a minute." });
      setAuthMode("signup"); setIsHardGate(false); setShowAuth(true);
      return;
    }
    setDecoding(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/decode-letter`, {
        method:"POST",
        headers:{ "Content-Type":"application/json", apikey:SUPABASE_KEY, Authorization:`Bearer ${user.token}` },
        body:JSON.stringify({ text:decodeText, who:mode }),
      });
      let data = {};
      try { data = await res.json(); } catch { /* handled below */ }
      if (typeof data.remaining === "number") setDecodeLeft({ remaining:data.remaining, limit:data.limit, plus:data.plus });
      if (res.ok && data.result) setDecodeResult(data.result);
      else if (res.status === 401) { setDecodeError({ text:"Please log in again to decode letters." }); setAuthMode("login"); setIsHardGate(false); setShowAuth(true); }
      else setDecodeError({ text:data.error || "Something went wrong. Please try again.", upgrade: res.status === 429 && data.plus === false });
    } catch { setDecodeError({ text:"Couldn't connect. Check your internet and try again." }); }
    setDecoding(false);
  };

  const getSchResults = () => {
    const { status, background, gpa, essay } = schAnswers;
    const gpaNum = parseFloat(gpa) || 0;
    return SCHOLARSHIPS.filter(s => {
      if (status && !s.status.includes(status)) return false;
      if (background && background !== "all" && !s.backgrounds.includes("all") && !s.backgrounds.includes(background)) return false;
      if (gpaNum < s.gpaMin) return false;
      if (essay === "no-essay" && !s.noEssay) return false;
      return true;
    }).sort((a,b) => b.amountNum - a.amountNum);
  };

  const handleSchAnswer = (qId, value) => {
    const newA = { ...schAnswers, [qId]: value };
    setSchAnswers(newA);
    setTimeout(() => {
      setSchStep(s => s + 1);
      if (qId === SQ[SQ.length - 1].id) saveQuizAnswers(newA);
    }, 220);
  };

  const CSS = `
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=Playfair+Display:ital,wght@0,700;1,500&display=swap');
    * { box-sizing:border-box; margin:0; padding:0; }
    ::-webkit-scrollbar { display:none; }
    .slide { animation:slideUp 0.3s ease; }
    @keyframes slideUp { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
    @keyframes fadeUp { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
    .fu { animation:fadeUp 0.45s ease forwards; }
    .nav-item { background:none; border:none; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:3px; padding:6px 8px; }
    input, textarea { background:${T.navyLight}; border:1px solid ${T.navyBorder}; border-radius:12px; color:${T.cream}; font-family:'DM Sans',sans-serif; font-size:14px; padding:13px 16px; width:100%; outline:none; transition:border-color 0.2s; box-sizing:border-box; }
    textarea { resize:none; }
    .btn { background:${accent}; color:#fff; border:none; border-radius:14px; padding:15px 24px; font-size:15px; font-weight:600; cursor:pointer; width:100%; font-family:'DM Sans',sans-serif; }
    .btn:disabled { opacity:0.4; cursor:not-allowed; }
    .pulse { animation:pulse 1.8s infinite; }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
    .fg-nav-logo { display:none; }

    /* ── Laptop & desktop layout (phones keep the layout above) ── */
    @media (min-width: 1024px) {
      .fg-plus-sheet { border-radius:24px !important; margin:auto; max-width:460px !important; }
      .fg-shell { max-width:none !important; margin:0 0 0 248px !important; }
      .fg-header, .fg-guest { padding-left:48px !important; padding-right:48px !important; }
      .fg-brand { visibility:hidden; }
      .fg-content { max-height:none !important; overflow:visible !important; max-width:1080px; margin:0 auto; padding:36px 48px 64px !important; }
      .fg-home-tiles { grid-template-columns:repeat(4, 1fr) !important; }
      .fg-nav { top:0 !important; bottom:0 !important; left:0 !important; transform:none !important; width:248px !important; max-width:none !important;
        flex-direction:column !important; justify-content:flex-start !important; gap:4px; padding:22px 16px !important;
        border-top:none !important; border-right:1px solid ${T.navyBorder}; }
      .fg-nav-logo { display:block; padding:0 12px 26px; }
      .fg-nav .nav-item { flex-direction:row; gap:14px; padding:11px 12px; border-radius:12px; width:100%; text-align:left; transition:background 0.15s; }
      .fg-nav .nav-item:hover { background:${T.navyLight}; }
      .fg-nav .nav-item.active { background:${accentDim}; }
      .fg-nav-icon { font-size:18px !important; }
      .fg-nav-label { font-size:14px !important; letter-spacing:0 !important; }
      .slide > .btn, .fg-content .btn { max-width:420px; }
      .fg-college-results { display:grid; grid-template-columns:1fr 1fr; }
      .fg-college-results > button { border-bottom:1px solid ${T.navyBorder} !important; }
      .fg-college-results > button:nth-child(odd) { border-right:1px solid ${T.navyBorder} !important; }
      .fg-college-stats { grid-template-columns:repeat(4, 1fr) !important; }
      .fg-college-cols { display:grid; grid-template-columns:1fr 1fr; gap:28px; align-items:start; }
    }
  `;

  // Email-link results, shown on top of any screen.
  const linkUi = (
    <>
      {askNewPassword && session && <NewPasswordModal onSave={saveNewPassword} onSkip={() => setAskNewPassword(false)} />}
      {notice && (
        <div role="status" onClick={() => setNotice("")} style={{ position:"fixed", top:16, left:"50%", transform:"translateX(-50%)", zIndex:1001, background:T.navyLight, border:`1px solid ${T.sage}`, color:T.cream, borderRadius:14, padding:"12px 18px", fontSize:14, fontFamily:"'DM Sans',sans-serif", maxWidth:"calc(100% - 32px)", boxShadow:"0 8px 24px rgba(0,0,0,0.4)", cursor:"pointer" }}>
          {notice}
        </div>
      )}
    </>
  );

  // ── MODE SELECTOR ──────────────────────────────────────────
  // Renewing a saved login that has expired: show a short splash, not the guest view.
  if (!authReady) return (
    <div style={{ minHeight:"100vh", background:T.navy, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'Playfair Display',serif", fontSize:32, color:T.cream }}>
      <style>{CSS}</style>
      <span className="pulse">FirstGen</span>
    </div>
  );

  if (!mode) return (
    <div style={{ minHeight:"100vh", background:T.navy, display:"flex", flexDirection:"column", fontFamily:"'DM Sans',sans-serif" }}>
      <style>{CSS}</style>
      <div style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"32px 24px", gap:40 }}>
        <div className="fu" style={{ textAlign:"center" }}>
          <div style={{ fontFamily:"'Playfair Display',serif", fontSize:13, letterSpacing:"0.25em", color:T.creamDim, textTransform:"uppercase", marginBottom:10 }}>Welcome to</div>
          <div style={{ fontFamily:"'Playfair Display',serif", fontSize:52, color:T.cream, lineHeight:1, marginBottom:8 }}>FirstGen</div>
          <div style={{ fontFamily:"'Playfair Display',serif", fontStyle:"italic", fontSize:18, color:T.creamDim }}>The guide they forgot to give you</div>
        </div>
        <div className="fu" style={{ width:"100%", maxWidth:360, animationDelay:"0.15s", opacity:0 }}>
          <div style={{ color:T.creamDim, fontSize:12, letterSpacing:"0.15em", textTransform:"uppercase", textAlign:"center", marginBottom:18 }}>I am a</div>
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {[
              { m:"student", icon:"🎓", title:"Student", sub:"First in my family to go to college", border:T.coral },
              { m:"parent", icon:"👨‍👩‍👧", title:"Parent", sub:"Supporting my first-gen student", border:T.sage },
            ].map(item => (
              <button key={item.m} onClick={gate(() => { setMode(item.m); setScreen("home"); })} style={{ background:T.navyMid, border:`1.5px solid ${item.border}`, borderRadius:20, padding:"22px 24px", cursor:"pointer", textAlign:"left", display:"flex", alignItems:"center", gap:18, transition:"background 0.2s" }}
                onMouseEnter={e => e.currentTarget.style.background=`${item.border}15`}
                onMouseLeave={e => e.currentTarget.style.background=T.navyMid}
              >
                <div style={{ fontSize:34 }}>{item.icon}</div>
                <div>
                  <div style={{ fontFamily:"'Playfair Display',serif", fontSize:22, color:T.cream, marginBottom:3 }}>{item.title}</div>
                  <div style={{ fontSize:13, color:T.creamDim }}>{item.sub}</div>
                </div>
                <div style={{ marginLeft:"auto", color:item.border, fontSize:20 }}>›</div>
              </button>
            ))}
          </div>
          <div style={{ marginTop:20, display:"flex", justifyContent:"center" }}>
            <button onClick={() => { setAuthMode("login"); setShowAuth(true); setIsHardGate(false); }} style={{ background:"none", border:"none", color:T.creamDim, fontSize:13, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
              Already have an account? <span style={{ color:T.coral }}>Log in</span>
            </button>
          </div>
        </div>
      </div>
      {showAuth && <AuthModal {...{authMode,setAuthMode,authEmail,setAuthEmail,authPassword,setAuthPassword,authName,setAuthName,authError,authLoading,handleAuth,handleForgotPassword,onContinueAsGuest:handleContinueAsGuest,accent:T.coral,isHardGate}} />}
      {linkUi}
    </div>
  );

  // ── MAIN APP ───────────────────────────────────────────────
  const navItems = [
    { icon:"🏠", label:"Home", s:"home" },
    { icon:"📖", label:"Guide", s:"guide" },
    { icon:"🏫", label:"Colleges", s:"colleges" },
    { icon:"🎓", label:"Scholarships", s:"scholarships" },
    ...(mode==="parent" ? [] : [{ icon:"📚", label:"Classes", s:"classes" }]),
    { icon:"🗂️", label:"Decode", s:"decode" },
    { icon:"🙋", label:"Ask", s:"ask" },
  ];

  return (
    <div className="fg-shell" style={{ minHeight:"100vh", background:T.navy, color:T.cream, fontFamily:"'DM Sans',sans-serif", maxWidth:430, margin:"0 auto", position:"relative" }}>
      <style>{CSS}</style>

      {linkUi}

      {/* Auth modal overlay */}
      {showAuth && <AuthModal {...{authMode,setAuthMode,authEmail,setAuthEmail,authPassword,setAuthPassword,authName,setAuthName,authError,authLoading,handleAuth,handleForgotPassword,onContinueAsGuest:!isHardGate?handleContinueAsGuest:null,accent,isHardGate}} />}

      {showPlus && (
        <PlusSheet user={user} plan={plan}
          onClose={() => setShowPlus(false)}
          onRequireAuth={() => { setShowPlus(false); setAuthMode("signup"); setIsHardGate(false); setShowAuth(true); }}
          onStarted={() => { checkoutPending.current = true; }}
          onRefresh={refreshPlan} />
      )}

      {/* Header */}
      <div className="fg-header" style={{ padding:"16px 20px 14px", display:"flex", justifyContent:"space-between", alignItems:"center", borderBottom:`1px solid ${T.navyBorder}` }}>
        <div className="fg-brand">
          <div style={{ fontFamily:"'Playfair Display',serif", fontSize:22, color:T.cream }}>FirstGen</div>
          <div style={{ fontSize:10, color:T.creamDim, letterSpacing:"0.12em", textTransform:"uppercase", marginTop:1 }}>{mode==="parent" ? "Parent Guide" : "Student Guide"}</div>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          {user ? (
            <button onClick={() => { endSession(); setClicks(0); }} style={{ background:accentDim, border:`1px solid ${accent}40`, borderRadius:10, color:accent, fontSize:11, fontWeight:600, padding:"6px 12px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }} title="Tap to log out">
              👋 {user.name}
            </button>
          ) : (
            <button onClick={() => { setAuthMode("signup"); setIsHardGate(false); setShowAuth(true); }} style={{ background:accentDim, border:`1px solid ${accent}40`, borderRadius:10, color:accent, fontSize:11, fontWeight:600, padding:"6px 12px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
              Sign Up
            </button>
          )}
          <button onClick={openPlus} aria-label={plus ? "Your FirstGen Plus subscription" : "Get FirstGen Plus"} style={{ background:plus?`${T.gold}22`:"none", border:`1px solid ${T.gold}66`, borderRadius:10, color:T.gold, fontSize:11, fontWeight:700, padding:"6px 10px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
            {plus ? "⭐ Plus" : "⭐ Go Plus"}
          </button>
          <button onClick={() => { setMode(null); setScreen("home"); setSelectedTopic(null); setSchStep(0); setSchAnswers({}); }} style={{ background:T.navyLight, border:`1px solid ${T.navyBorder}`, borderRadius:10, color:T.creamDim, fontSize:11, fontWeight:600, padding:"6px 12px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
            Switch
          </button>
        </div>
      </div>

      {/* Guest banner */}
      {!user && (
        <div className="fg-guest" style={{ background:`${T.coral}12`, borderBottom:`1px solid ${T.coral}25`, padding:"10px 20px", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div style={{ fontSize:12, color:T.creamDim }}>👀 Exploring as guest ({FREE_CLICKS - clicks} free clicks left)</div>
          <button onClick={() => { setAuthMode("signup"); setIsHardGate(false); setShowAuth(true); }} style={{ background:"none", border:"none", color:T.coral, fontSize:12, fontWeight:600, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
            Sign up free →
          </button>
        </div>
      )}

      {/* Scrollable Content */}
      <div className="fg-content" style={{ padding:"20px 20px 120px", overflowY:"auto", maxHeight:"calc(100vh - 130px)" }}>

        {/* ── HOME ── */}
        {screen==="home" && (
          <div className="slide">
            <div style={{ marginBottom:28 }}>
              <div style={{ fontFamily:"'Playfair Display',serif", fontSize:30, lineHeight:1.2, marginBottom:8 }}>
                {mode==="parent" ? <>Everything you need to <em style={{color:accent}}>support</em> them.</> : <>The rules they <em style={{color:accent}}>forgot</em> to tell you.</>}
              </div>
              <div style={{ color:T.creamDim, fontSize:14, lineHeight:1.6 }}>
                {mode==="parent" ? "A guide for parents navigating college alongside their first-gen student." : "What college-educated families already know — now yours too."}
              </div>
            </div>
            {mode!=="parent" && (
              <button onClick={gate(() => setScreen("classes"))} style={{ display:"flex", alignItems:"center", gap:14, width:"100%", background:T.navyMid, border:`1px solid ${accent}55`, borderRadius:18, padding:"16px 18px", cursor:"pointer", textAlign:"left", marginBottom:12 }}>
                <div style={{ fontSize:28 }}>📚</div>
                <div style={{ flex:1 }}>
                  <div style={{ color:T.cream, fontSize:14, fontWeight:600 }}>Classes & Homework{!plus && <PlusTag style={{ marginLeft:8, verticalAlign:"middle" }} />}</div>
                  <div style={{ color:T.creamDim, fontSize:12, marginTop:2 }}>See what's due today and this week</div>
                </div>
                <div style={{ color:accent, fontSize:18 }}>›</div>
              </button>
            )}
            <div className="fg-home-tiles" style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:24 }}>
              {[
                { icon:"📖", label:"Survival Guide", s:"guide", color:accent },
                { icon:"🏫", label:"College Search", s:"colleges", color:T.gold },
                { icon:"🎓", label:"Find Scholarships", s:"scholarships", color:mode==="parent"?T.coral:T.sage },
                { icon:"🗂️", label:"Decode a Letter", s:"decode", color:T.creamDim },
              ].map(t => (
                <button key={t.s} onClick={gate(() => setScreen(t.s))} style={{ background:T.navyMid, border:`1px solid ${t.color}30`, borderRadius:18, padding:"20px 16px", cursor:"pointer", textAlign:"left", transition:"border-color 0.2s" }}
                  onMouseEnter={e => e.currentTarget.style.borderColor=`${t.color}70`}
                  onMouseLeave={e => e.currentTarget.style.borderColor=`${t.color}30`}
                >
                  <div style={{ fontSize:26, marginBottom:10 }}>{t.icon}</div>
                  <div style={{ color:T.cream, fontSize:13, fontWeight:600 }}>{t.label}</div>
                </button>
              ))}
            </div>
            <div style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:18, padding:20, borderLeft:`3px solid ${accent}` }}>
              <div style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:accentDim, color:accent, display:"inline-block", marginBottom:10 }}>{mode==="parent"?"👋 For Parents":"💡 Did You Know"}</div>
              <div style={{ fontSize:14, lineHeight:1.7, color:T.creamDim }}>
                {mode==="parent" ? <>FERPA means your student's school <strong style={{color:T.cream}}>cannot share grades with you</strong> without their written consent.</> : <>You can <strong style={{color:T.cream}}>appeal your financial aid package</strong> — most students don't know this. One email can get you more money.</>}
              </div>
            </div>
            <div style={{ marginTop:16, background:T.navyLight, borderRadius:18, padding:20, textAlign:"center" }}>
              <div style={{ fontFamily:"'Playfair Display',serif", fontSize:44, color:accent }}>{mode==="parent"?"1 in 3":"89%"}</div>
              <div style={{ color:T.creamDim, fontSize:13, marginTop:6, lineHeight:1.5 }}>{mode==="parent"?"college students today are the first in their family to attend.":"of first-gen students say nobody explained how college actually works."}</div>
            </div>
          </div>
        )}

        {/* ── CLASSES & HOMEWORK ── */}
        {screen==="classes" && user && !plan && (
          <div className="pulse" style={{ color:T.creamDim, fontSize:13.5, padding:"12px 4px" }}>Loading…</div>
        )}
        {screen==="classes" && user && plan && !plus && (
          <div className="slide">
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, marginBottom:16 }}>Classes & Homework</div>
            <PlusLock icon="📚" title="Never miss an assignment"
              text="Add your classes and homework, and see what's due today, this week, and what's late. Anything you already added is saved and comes back when you subscribe."
              onUpgrade={openPlus} />
          </div>
        )}
        {screen==="classes" && (!user || plus) && (
          <Tracker
            user={user}
            accent={accent}
            onRequireAuth={() => { setAuthMode("signup"); setIsHardGate(false); setShowAuth(true); }}
            onLogin={() => { setAuthMode("login"); setIsHardGate(false); setShowAuth(true); }}
          />
        )}

        {/* ── GUIDE ── */}
        {screen==="guide" && !selectedTopic && (
          <div className="slide">
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, marginBottom:4 }}>{mode==="parent"?"Parent Guide":"Survival Guide"}</div>
            <div style={{ color:T.creamDim, fontSize:13, marginBottom:20 }}>{mode==="parent"?"How to help without overstepping":"The unwritten rules of college life"}</div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {guide.map((t,i) => (
                <button key={i} onClick={gate(() => setSelectedTopic(t))} style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:16, padding:16, cursor:"pointer", textAlign:"left", display:"flex", alignItems:"center", gap:14, transition:"border-color 0.2s" }}
                  onMouseEnter={e => e.currentTarget.style.borderColor=`${t.color}60`}
                  onMouseLeave={e => e.currentTarget.style.borderColor=T.navyBorder}
                >
                  <div style={{ fontSize:24, width:46, height:46, background:`${t.color}15`, borderRadius:12, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>{t.emoji}</div>
                  <div style={{ flex:1 }}>
                    <div style={{ color:T.cream, fontSize:14, fontWeight:600, marginBottom:5 }}>{t.title}</div>
                    <span style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:`${t.color}18`, color:t.color }}>{t.tag}</span>
                  </div>
                  <div style={{ color:T.creamFaint, fontSize:18 }}>›</div>
                </button>
              ))}
            </div>
          </div>
        )}
        {screen==="guide" && selectedTopic && (
          <div className="slide">
            <button onClick={() => setSelectedTopic(null)} style={{ background:"none", border:"none", color:accent, cursor:"pointer", fontSize:14, marginBottom:18, padding:0 }}>← Back</button>
            <div style={{ fontSize:38, marginBottom:10 }}>{selectedTopic.emoji}</div>
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:24, marginBottom:8 }}>{selectedTopic.title}</div>
            <span style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:`${selectedTopic.color}18`, color:selectedTopic.color, marginBottom:22, display:"inline-block" }}>{selectedTopic.tag}</span>
            <div style={{ display:"flex", flexDirection:"column", gap:10, marginBottom:20 }}>
              {selectedTopic.steps.map((s,i) => (
                <div key={i} style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:12, padding:"14px 16px", fontSize:14, lineHeight:1.6, color:T.creamDim, display:"flex", gap:12 }}>
                  <span style={{ color:selectedTopic.color, fontWeight:700, flexShrink:0 }}>→</span><span>{s}</span>
                </div>
              ))}
            </div>
            {selectedTopic.example && (
              <div style={{ background:"#0A0D18", border:`1px solid ${selectedTopic.color}35`, borderRadius:14, padding:18 }}>
                <div style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:`${selectedTopic.color}18`, color:selectedTopic.color, display:"inline-block", marginBottom:12 }}>Example Email</div>
                <div style={{ fontSize:13, color:"#AAA", lineHeight:1.8, whiteSpace:"pre-wrap", fontFamily:"monospace" }}>{selectedTopic.example}</div>
              </div>
            )}
          </div>
        )}

        {/* ── COLLEGES ── */}
        {screen==="colleges" && <Colleges curated={COLLEGES} accent={accent} gate={gate} plus={plus} onUpgrade={openPlus} />}

        {/* ── SCHOLARSHIPS ── */}
        {screen==="scholarships" && schStep===0 && (
          <div className="slide">
            <div style={{ fontSize:40, marginBottom:16 }}>🎓</div>
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:28, lineHeight:1.2, marginBottom:10 }}>
              Find scholarships<br /><em style={{ color:accent }}>you actually qualify for.</em>
            </div>
            <div style={{ color:T.creamDim, fontSize:14, lineHeight:1.7, marginBottom:28 }}>
              Real, verified scholarships — not fake listings. Answer 4 quick questions and we'll match you with the ones worth your time.
            </div>
            <button onClick={gate(() => setSchStep(1))} style={{ background:accent, color:"#fff", border:"none", borderRadius:14, padding:"15px 24px", fontSize:15, fontWeight:600, cursor:"pointer", width:"100%", fontFamily:"'DM Sans',sans-serif" }}>
              Find My Scholarships →
            </button>
            <div style={{ marginTop:14, textAlign:"center", color:T.creamFaint, fontSize:12 }}>{SCHOLARSHIPS.length} verified scholarships in our database</div>
          </div>
        )}
        {screen==="scholarships" && schStep>=1 && schStep<=SQ.length && (
          <div className="slide" key={schStep}>
            <div style={{ display:"flex", gap:6, marginBottom:28 }}>
              {SQ.map((_,i) => <div key={i} style={{ height:3, flex:1, borderRadius:2, background:i<schStep?accent:T.navyBorder, transition:"background 0.3s" }} />)}
            </div>
            <div style={{ color:T.creamDim, fontSize:12, letterSpacing:"0.15em", textTransform:"uppercase", marginBottom:10 }}>Question {schStep} of {SQ.length}</div>
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:24, marginBottom:26, lineHeight:1.3 }}>{SQ[schStep-1].label}</div>
            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {SQ[schStep-1].options.map(opt => (
                <button key={opt.value} onClick={() => handleSchAnswer(SQ[schStep-1].id, opt.value)} style={{ background:schAnswers[SQ[schStep-1].id]===opt.value?`${accent}20`:T.navyMid, border:`1.5px solid ${schAnswers[SQ[schStep-1].id]===opt.value?accent:T.navyBorder}`, borderRadius:14, padding:"16px 18px", cursor:"pointer", textAlign:"left", color:T.cream, fontSize:14, fontWeight:500, fontFamily:"'DM Sans',sans-serif", transition:"all 0.15s" }}>
                  {opt.label}
                </button>
              ))}
            </div>
            {schStep>1 && <button onClick={() => setSchStep(s=>s-1)} style={{ background:"none", border:"none", color:T.creamDim, cursor:"pointer", fontSize:13, marginTop:18, padding:0, fontFamily:"'DM Sans',sans-serif" }}>← Back</button>}
          </div>
        )}
        {screen==="scholarships" && schStep > SQ.length && (
          <ScholarshipResults results={getSchResults()} expandedSch={expandedSch} setExpandedSch={setExpandedSch} onReset={() => { setSchStep(0); setSchAnswers({}); setExpandedSch(null); }} accent={accent} savedScholarships={savedScholarships} toggleSaveScholarship={toggleSaveScholarship} user={user} onRequireAuth={() => { setAuthMode("signup"); setIsHardGate(true); setShowAuth(true); }} />
        )}

        {/* ── DECODE ── */}
        {screen==="decode" && (
          <div className="slide">
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, marginBottom:4 }}>Decode a Letter</div>
            <div style={{ color:T.creamDim, fontSize:13, marginBottom:20 }}>Paste any financial aid letter, tuition bill, or confusing school email</div>
            <textarea rows={6} maxLength={8000} aria-label="Letter to decode" placeholder="Paste the confusing text here..." value={decodeText} onChange={e => setDecodeText(e.target.value)} style={{ marginBottom:8 }} />
            <div style={{ display:"flex", justifyContent:"space-between", gap:12, color:T.creamFaint, fontSize:11, lineHeight:1.5, marginBottom:12 }}>
              <span>🔒 Leave out your Social Security number and bank details.</span>
              <span style={{ whiteSpace:"nowrap" }}>{decodeLeft ? `${decodeLeft.remaining} of ${decodeLeft.limit} left today` : user ? "" : "Free with an account"}</span>
            </div>
            <button style={{ background:accent, color:"#fff", border:"none", borderRadius:14, padding:"15px 24px", fontSize:15, fontWeight:600, cursor:"pointer", width:"100%", fontFamily:"'DM Sans',sans-serif", opacity:decoding||!decodeText.trim()?0.4:1 }} onClick={handleDecode} disabled={decoding||!decodeText.trim()}>
              {decoding ? "Decoding..." : "Explain This to Me"}
            </button>
            {decoding && <div style={{ textAlign:"center", padding:32, color:T.creamDim }}><div className="pulse" style={{ fontSize:32, marginBottom:8 }}>🧠</div><div style={{ fontSize:13 }}>Breaking it down...</div></div>}
            {decodeError && (
              <div role="alert" style={{ marginTop:16, background:T.navyMid, border:`1px solid ${T.coral}55`, borderRadius:14, padding:16, fontSize:13, lineHeight:1.6, color:T.cream }}>
                {decodeError.text}
                {decodeError.upgrade && (
                  <button onClick={() => setShowPlus(true)} style={{ display:"block", marginTop:12, background:T.coral, color:"#fff", border:"none", borderRadius:10, padding:"10px 16px", fontSize:13, fontWeight:600, cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
                    ⭐ Get more with Plus
                  </button>
                )}
              </div>
            )}
            {decodeResult && (
              <div style={{ marginTop:20, background:T.navyMid, border:`1px solid ${accent}35`, borderRadius:16, padding:20 }}>
                <div style={{ fontSize:10, fontWeight:600, letterSpacing:"0.1em", textTransform:"uppercase", padding:"3px 9px", borderRadius:20, background:accentDim, color:accent, display:"inline-block", marginBottom:14 }}>Plain English</div>
                <div style={{ fontSize:14, lineHeight:1.8, color:T.creamDim, whiteSpace:"pre-wrap" }}>{decodeResult}</div>
              </div>
            )}
          </div>
        )}

        {/* ── ASK ── */}
        {screen==="ask" && (
          <div className="slide">
            <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, marginBottom:4 }}>Ask Anything</div>
            <div style={{ color:T.creamDim, fontSize:13, marginBottom:20 }}>No dumb questions. Real answers from people who've been through it.</div>
            <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
              {anonQuestions.map((item,i) => (
                <div key={i} style={{ background:T.navyMid, border:`1px solid ${T.navyBorder}`, borderRadius:18, padding:18 }}>
                  <div style={{ fontSize:14, fontWeight:600, marginBottom:10, color:T.cream, lineHeight:1.5 }}>❓ {item.q}</div>
                  <div style={{ fontSize:13, color:T.creamDim, lineHeight:1.7, marginBottom:14, paddingLeft:14, borderLeft:`2px solid ${accent}` }}>{item.a}</div>
                  <button onClick={gate(() => setVotes(v => ({...v,[i]:true})))} style={{ background:votes[i]?accentDim:T.navyLight, border:`1px solid ${votes[i]?accent:T.navyBorder}`, borderRadius:8, color:votes[i]?accent:T.creamDim, fontSize:12, padding:"7px 14px", cursor:"pointer", fontFamily:"'DM Sans',sans-serif" }}>
                    {votes[i]?"✓ Helpful":"👍 This helped"} · {item.votes+(votes[i]?1:0)}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Bottom Nav */}
      <nav className="fg-nav" aria-label="Main" style={{ position:"fixed", bottom:0, left:"50%", transform:"translateX(-50%)", width:"100%", maxWidth:430, background:T.navy, borderTop:`1px solid ${T.navyBorder}`, display:"flex", justifyContent:"space-around", padding:"10px 0 18px" }}>
        <div className="fg-nav-logo">
          <div style={{ display:"flex", alignItems:"center", gap:12 }}>
            {/* Same "F." mark as the app icon (public/icon-192.png) */}
            <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" style={{ flexShrink:0 }}>
              <rect x="0.5" y="0.5" width="43" height="43" rx="10" fill={T.navy} stroke={T.navyBorder} />
              <text x="19" y="31" textAnchor="middle" fontFamily="'Playfair Display',serif" fontSize="27" fontWeight="700" fill={T.cream}>F</text>
              <circle cx="31.5" cy="29" r="3.6" fill={T.coral} />
            </svg>
            <div>
              <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, color:T.cream, lineHeight:1.1 }}>FirstGen</div>
              <div style={{ fontSize:10, color:T.creamDim, letterSpacing:"0.12em", textTransform:"uppercase", marginTop:3 }}>{mode==="parent" ? "Parent Guide" : "Student Guide"}</div>
            </div>
          </div>
        </div>
        {navItems.map(n => (
          <button key={n.s} className={`nav-item${screen===n.s ? " active" : ""}`} aria-current={screen===n.s ? "page" : undefined} onClick={gate(() => { setScreen(n.s); setSelectedTopic(null); })}>
            <span className="fg-nav-icon" style={{ fontSize:20 }}>{n.icon}</span>
            <span className="fg-nav-label" style={{ fontSize:8, color:screen===n.s?accent:T.creamFaint, fontWeight:screen===n.s?600:400, letterSpacing:"0.04em" }}>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
