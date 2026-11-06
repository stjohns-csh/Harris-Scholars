import { Link, Route, Routes } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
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
import { SignIn } from "./pages/SignIn";
import { SampleDashboard } from "./pages/SampleDashboard";
import { StudentDashboard } from "./pages/StudentDashboard";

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
      <Route path="apply" element={<RequireAuth><StudentDashboard /></RequireAuth>} />
      <Route path="apply/part/:n" element={<RequireAuth><ApplyPart /></RequireAuth>} />
      {/* Sample screen kept for design review only */}
      <Route path="sample-dashboard" element={<SampleDashboard />} />
    </Routes>
  );
}
