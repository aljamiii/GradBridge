// PAGE (public, no login): the family version of a Decision Report, in Bangla.
// Opened from a link the student shares (/r/:token). Every number here was
// computed by GradBridge's rules; the sentences around the numbers are built
// from them directly, and the optional AI paragraph only explains them.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { Card, Badge, Spinner, cx } from "../components/ui";
import Icon from "../components/Icon";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bn = (v) => String(v).replace(/\d/g, (d) => BN_DIGITS[d]);
const lakh = (bdt) => (bdt ? `${bn((bdt / 100000).toFixed(1))} লাখ টাকা` : null);
const DEGREE = { Masters: "মাস্টার্স", PhD: "পিএইচডি" };

const VERDICT = {
  eligible: { text: "ভর্তির যোগ্যতা আছে", tone: "green" },
  borderline: { text: "সীমারেখায়: আবেদন আরও শক্ত করা দরকার", tone: "amber" },
  "not-eligible": { text: "এখনো যোগ্য নয়: কিছু শর্ত পূরণ করতে হবে", tone: "red" },
};

export default function FamilyReport() {
  const { token } = useParams();
  const [state, setState] = useState({ loading: true, report: null, error: "" });

  useEffect(() => {
    // Private family page: keep it out of search engines.
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    const previousTitle = document.title;
    document.title = "পরিবারের জন্য রিপোর্ট · GradBridge";
    return () => {
      meta.remove();
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    api(`/api/public/reports/${encodeURIComponent(token)}`)
      .then((d) => setState({ loading: false, report: d.report, error: "" }))
      .catch((err) =>
        setState({
          loading: false,
          report: null,
          error: err.status === 404 ? "এই লিংকটি আর কাজ করছে না। শিক্ষার্থী হয়তো লিংকটি বন্ধ করেছে, অথবা মেয়াদ শেষ হয়েছে।" : "এই মুহূর্তে রিপোর্টটি খোলা যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
        })
      );
  }, [token]);

  const { loading, report: r, error } = state;

  return (
    <div lang="bn" className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <header className="mb-6 flex items-center justify-between gap-3 print:mb-3">
        <Link to="/" className="flex items-center gap-2 font-bold text-ink-900">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white"><Icon name="bridge" className="h-4 w-4" /></span>
          GradBridge
        </Link>
        {r && (
          <button type="button" onClick={() => window.print()}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-slate-50 print:hidden">
            PDF হিসেবে রাখুন
          </button>
        )}
      </header>

      {loading && <p className="flex items-center gap-2 text-ink-500"><Spinner className="h-4 w-4" /> রিপোর্ট খোলা হচ্ছে… (প্রথমবার ২০ সেকেন্ড পর্যন্ত লাগতে পারে)</p>}
      {error && <Card><p className="text-ink-700">{error}</p></Card>}

      {r && (
        <div className="space-y-5">
          <Card>
            <p className="text-sm text-ink-500">পরিবারের জন্য সারসংক্ষেপ</p>
            <h1 className="mt-1 text-2xl font-bold leading-snug text-ink-900">
              {r.bn?.headline ?? `${r.studentFirstName || "শিক্ষার্থী"}-এর জন্য সবচেয়ে উপযুক্ত দেশ: ${r.countries[0]?.countryBn ?? ""}`}
            </h1>
            <p className="mt-2 text-sm text-ink-600">
              {r.studentFirstName && <>{r.studentFirstName} </>}
              {DEGREE[r.degreeLevel] ?? "উচ্চশিক্ষা"}{r.field ? ` (${r.field})` : ""} পড়ার জন্য {bn(r.countries.length)}টি দেশ তুলনা করেছে।
              {r.budgetUSD && r.usdToBdt ? ` বছরে বাজেট প্রায় ${lakh(r.budgetUSD * r.usdToBdt)}।` : ""}
            </p>
            {r.bn?.summary && (
              <div className="mt-4 rounded-xl bg-brand-50/60 p-4">
                <p className="leading-relaxed text-ink-800">{r.bn.summary}</p>
                <p className="mt-2 text-xs text-ink-400">এই অনুচ্ছেদটি AI দিয়ে লেখা, নিচের সংখ্যাগুলোর ভিত্তিতে।</p>
              </div>
            )}
          </Card>

          {r.countries.map((c) => {
            const v = c.eligibility ? VERDICT[c.eligibility.verdict] : null;
            const note = r.bn?.countries?.find((x) => x.country === c.country)?.note;
            const share = r.budgetUSD && c.costUSD ? Math.round((r.budgetUSD / c.costUSD) * 100) : null;
            return (
              <Card key={c.country} className="break-inside-avoid">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-ink-900">
                    <span className="text-brand-600">{bn(c.rank)}.</span> {c.countryBn}
                  </h2>
                  <Badge tone="brand">সামগ্রিক মিল {bn(c.overall)}/১০০</Badge>
                </div>
                {note && <p className="mt-2 leading-relaxed text-ink-700">{note}</p>}

                <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Fact label="ভর্তির যোগ্যতা">
                    {v ? <span className={cx(v.tone === "green" && "text-emerald-700", v.tone === "amber" && "text-amber-700", v.tone === "red" && "text-red-700")}>
                      {v.text} ({bn(c.eligibility.percent)}%)
                    </span> : "তথ্য নেই"}
                  </Fact>
                  <Fact label="প্রথম বছরের আনুমানিক খরচ">
                    {lakh(c.costBDT) ?? "তথ্য নেই"}
                    <span className="block text-xs text-ink-400">টিউশন, থাকা-খাওয়া, ভিসা ও স্বাস্থ্যবীমা সহ{share == null ? "" : share >= 100 ? " · বাজেটের মধ্যে" : ` · বাজেটে ${bn(share)}% মেটে`}</span>
                  </Fact>
                  <Fact label="স্কলারশিপ">
                    {c.scholarships ? `${bn(c.scholarships.total)}টি পাওয়া গেছে (${bn(c.scholarships.fullyFunded)}টি সম্পূর্ণ অর্থায়িত)` : "তথ্য নেই"}
                  </Fact>
                  <Fact label="সেখানে পরিচিত বাংলাদেশি">
                    {c.community ? `${bn(c.community.students)} জন শিক্ষার্থী, ${bn(c.community.mentors)} জন যাচাইকৃত মেন্টর` : "তথ্য নেই"}
                    <span className="block text-xs text-ink-400">যারা GradBridge-এ আছেন এবং সাহায্য করতে রাজি</span>
                  </Fact>
                  {c.safety != null && (
                    <Fact label="নিরাপত্তা">{bn(c.safety)}/১০০{c.cities?.length ? ` · ${c.cities.join(", ")}` : ""}</Fact>
                  )}
                </dl>
              </Card>
            );
          })}

          {r.bn?.questions?.length > 0 && (
            <Card>
              <h2 className="font-semibold text-ink-900">একসাথে আলোচনা করার মতো প্রশ্ন</h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-ink-700">
                {r.bn.questions.map((q, i) => <li key={i}>{q}</li>)}
              </ol>
            </Card>
          )}

          <p className="text-xs leading-relaxed text-ink-400">
            {r.generatedAt && <>তৈরি: {new Date(r.generatedAt).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric" })}। </>}
            ক্রম ও নম্বরগুলো GradBridge-এর নিয়ম দিয়ে হিসাব করা; খরচ আনুমানিক। এটি দিকনির্দেশনা, চূড়ান্ত পরামর্শ নয়।
            ভর্তি ও ভিসার শর্ত বিশ্ববিদ্যালয় ও সরকারি ওয়েবসাইটে যাচাই করুন।
          </p>
        </div>
      )}
    </div>
  );
}

function Fact({ label, children }) {
  return (
    <div className="rounded-xl bg-white/50 p-3">
      <dt className="text-xs font-semibold text-ink-400">{label}</dt>
      <dd className="mt-0.5 text-ink-800">{children}</dd>
    </div>
  );
}
