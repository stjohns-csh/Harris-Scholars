import { Suspense, lazy, useEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { ChairApplication } from "./chair/ChairApplication";
import { ChairApplications } from "./chair/ChairApplications";
import { ChairAssignments } from "./chair/ChairAssignments";
import { ChairRecords } from "./chair/ChairRecords";
import { ChairMessages } from "./chair/ChairMessages";
import { RequireChair } from "./chair/RequireChair";
import { RequireReviewer } from "./review/RequireReviewer";
import { ReviewApplication } from "./review/ReviewApplication";
import { ReviewList } from "./review/ReviewList";
import { ReviewPicks } from "./review/ReviewPicks";
import { RoleLanding } from "./auth/RoleLanding";
import { Layout } from "./components/Layout";
import { ApplyPart } from "./pages/ApplyPart";
import { Committee } from "./pages/Committee";
import { Contact } from "./pages/Contact";
import { Dates } from "./pages/Dates";
import { Eligibility } from "./pages/Eligibility";
import { Faq } from "./pages/Faq";
import { Gallery } from "./pages/Gallery";
import { Home } from "./pages/Home";
import { PastRecipients } from "./pages/PastRecipients";
import { SendPage } from "./pages/SendPage";
import { SignIn } from "./pages/SignIn";
import { SampleDashboard } from "./pages/SampleDashboard";
import { StudentDashboard } from "./pages/StudentDashboard";

const ReviewPrint = lazy(() => import("./chair/ChairPrint").then((m) => ({ default: m.ReviewPrint })));
const ChairPrint = lazy(() => import("./chair/ChairPrint").then((m) => ({ default: m.ChairPrint })));

/** Every time the person moves to another page, start at the top of it (a link to #something still goes there). */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);
  return null;
}

function NotFound() {
  return (
    <div className="stack">
      <h1>We could not find that page</h1>
      <p>
        Please go back to the <Link to="/">home page</Link>.
      </p>
    </div>
  );
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="eligibility" element={<Eligibility />} />
          <Route path="dates" element={<Dates />} />
          <Route path="faq" element={<Faq />} />
          <Route path="past-recipients" element={<PastRecipients />} />
          <Route path="contact" element={<Contact />} />
          <Route path="committee" element={<Committee />} />
          <Route path="sign-in" element={<SignIn />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        {/* Signed-in application: checklist at /apply, one page per part at /apply/part/:n (step 3) */}
        <Route path="apply" element={<RequireAuth><RoleLanding><StudentDashboard /></RoleLanding></RequireAuth>} />
        <Route path="apply/part/:n" element={<RequireAuth><ApplyPart /></RequireAuth>} />
        {/* Committee chair (and administrator): applications, materials, messages, print packet */}
        <Route path="chair" element={<RequireChair><ChairApplications /></RequireChair>} />
        <Route path="chair/applications/:id" element={<RequireChair><ChairApplication /></RequireChair>} />
        <Route path="chair/applications/:id/print" element={<Suspense fallback={<p role="status">One moment…</p>}><ChairPrint /></Suspense>} />
        <Route path="chair/assignments" element={<RequireChair><ChairAssignments /></RequireChair>} />
        <Route path="chair/messages" element={<RequireChair><ChairMessages /></RequireChair>} />
        <Route path="chair/records" element={<RequireChair><ChairRecords /></RequireChair>} />
        {/* Committee reviewers (the chair and an administrator may also score): their applications, score sheet, top picks, print */}
        <Route path="review" element={<RequireReviewer><ReviewList /></RequireReviewer>} />
        <Route path="review/picks" element={<RequireReviewer><ReviewPicks /></RequireReviewer>} />
        <Route path="review/:id" element={<RequireReviewer><ReviewApplication /></RequireReviewer>} />
        <Route path="review/:id/print" element={<Suspense fallback={<p role="status">One moment…</p>}><ReviewPrint /></Suspense>} />
        {/* Counselor and recommender personal link: no account, no sign-in */}
        <Route path="send/:token" element={<SendPage />} />
        {/* Sample screen kept for design review only */}
        <Route path="sample-dashboard" element={<SampleDashboard />} />
      </Routes>
    </>
  );
}
