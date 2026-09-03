"use client";

import Link from "next/link";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

// Public marketing page, reached before sign-in — the real /campuses API
// is authenticated (campus data is only visible to staff), so this list of
// locations for the inquiry form is maintained here rather than fetched.
const campusOptions = ["Main Campus, City Branch", "North Campus", "Coaching Center"];

const schema = z.object({
  fullName: z.string().min(1, "Full name is required"),
  email: z.string().min(1, "Email address is required").email("Enter a valid email address"),
  campus: z.string().min(1, "Please select a campus of interest"),
  message: z.string().min(1, "Please share a brief message"),
});

type FormValues = z.infer<typeof schema>;

const programs = [
  {
    icon: "book" as const,
    title: "K to 12 Elementary Program",
    description:
      "Building robust foundational skills in phonics, reading comprehension, and basic grammar through interactive storytelling and structured play.",
    tags: ["Phonics Foundation", "Basic Grammar", "Interactive Learning"],
    dark: false,
  },
  {
    icon: "pencil" as const,
    title: "Middle School",
    description:
      "Transitioning to analytical reading, essay composition, and advanced grammatical structures, preparing students for rigorous high school academics.",
    tags: ["Grades 6 to 8 Standards"],
    dark: true,
  },
  {
    icon: "cap" as const,
    title: "High School Mastery",
    description:
      "Rigorous preparation for university level discourse. Curriculum includes critical literature analysis, debate, and advanced rhetoric.",
    tags: [],
    dark: false,
  },
  {
    icon: "flask" as const,
    title: "Specialized Language Coaching",
    description:
      "Targeted intervention and acceleration programs offering IELTS and TOEFL preparation, executive communication skills, and bespoke tutoring.",
    tags: [],
    dark: false,
  },
];

const scheduleRows = [
  { icon: "clock" as const, label: "Morning Assembly", timing: "08:00 AM to 08:30 AM" },
  { icon: "book" as const, label: "Standard School Hours", timing: "08:30 AM to 02:30 PM" },
  { icon: "refresh" as const, label: "Central Recess", timing: "11:30 AM to 12:15 PM" },
  { icon: "users" as const, label: "Specialized Coaching Shift", timing: "03:00 PM to 05:00 PM" },
  { icon: "landmark" as const, label: "Administration Office Hours", timing: "08:00 AM to 04:00 PM" },
];

const research = [
  {
    icon: "book" as const,
    title: "Pedagogical Innovation",
    description: "Focus on modern teaching methodologies and curriculum development to ensure students receive the most effective language education.",
  },
  {
    icon: "bar-chart" as const,
    title: "Student Growth Analytics",
    description: "Data driven insights to personalize learning paths, identifying individual strengths and areas for improvement through advanced metrics.",
  },
  {
    icon: "shield" as const,
    title: "Global Academic Standards",
    description: "Aligning programs with international benchmarks and certifications to ensure graduates are competitive on a global stage.",
  },
];

export default function LandingPage() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitSuccessful },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(() => {
    reset();
  });

  return (
    <div className="flex-1 bg-white">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <span className="flex items-center gap-2 text-lg font-bold text-navy-900">
            <Icon name="cap" size={20} className="text-brand-600" />
            EWE School
          </span>
          <Link href="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-br from-brand-50 via-white to-slate-50">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 lg:grid-cols-2 lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-600 shadow-sm">
              <Icon name="cap" size={14} />
              Est. 2005, Premier English Education
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight text-navy-900 sm:text-5xl">
              EWE: Excellence in Multi Campus Education
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted">
              At English With Experts, we forge the leaders of tomorrow through rigorous academic
              standards, unwavering ethical values, and a commitment to comprehensive excellence
              across our centralized, secure multi campus network. Our vision extends beyond
              language acquisition to foster critical thinking and global citizenship.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <Button size="lg">
                Explore Curriculum
                <Icon name="arrow-right" size={16} />
              </Button>
              <Button size="lg" variant="ghost">
                Contact Administration
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="aspect-[4/3] w-full rounded-2xl bg-gradient-to-br from-navy-900 via-brand-600 to-brand-500 shadow-lg" />
            <div className="absolute -bottom-6 left-1/2 flex w-[92%] -translate-x-1/2 items-center justify-between rounded-xl border border-border bg-white px-6 py-4 text-center shadow-lg">
              <div>
                <p className="text-lg font-extrabold text-navy-900">5+</p>
                <p className="text-xs font-semibold uppercase text-muted">Campuses</p>
              </div>
              <div>
                <p className="text-lg font-extrabold text-navy-900">10k+</p>
                <p className="text-xs font-semibold uppercase text-muted">Alumni</p>
              </div>
              <div>
                <p className="text-lg font-extrabold text-navy-900">100%</p>
                <p className="text-xs font-semibold uppercase text-muted">Excellence</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold text-navy-900">Comprehensive Academic Programs</h2>
          <p className="mt-3 text-muted">
            Our structured progression from foundational literacy to advanced mastery ensures every
            student reaches their full communicative potential across all educational stages.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {programs.map((program) => (
            <div
              key={program.title}
              className={`rounded-2xl p-6 ${program.dark ? "bg-navy-900 text-white" : "border border-border bg-slate-50 text-navy-900"}`}
            >
              <span
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${program.dark ? "bg-white/10 text-white" : "bg-white text-brand-600"}`}
              >
                <Icon name={program.icon} size={18} />
              </span>
              <h3 className="mt-4 text-lg font-bold">{program.title}</h3>
              <p className={`mt-2 text-sm leading-relaxed ${program.dark ? "text-white/70" : "text-muted"}`}>
                {program.description}
              </p>
              {program.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {program.tags.map((tag) => (
                    <span
                      key={tag}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        program.dark ? "bg-white/10 text-white/90" : "bg-white text-navy-900 border border-border"
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="bg-brand-50 py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="text-3xl font-extrabold text-navy-900">Structured For Success</h2>
            <p className="mt-3 max-w-md text-muted">
              Our centralized daily schedules are meticulously designed to balance rigorous academic
              instruction with necessary restorative periods, ensuring optimal cognitive performance
              across all campuses.
            </p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
            <div className="grid grid-cols-2 bg-slate-50 px-6 py-3 text-xs font-semibold uppercase tracking-wide text-muted">
              <span>Activity or Shift</span>
              <span className="text-right">Standard Timing</span>
            </div>
            {scheduleRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between border-t border-border px-6 py-4">
                <span className="flex items-center gap-2.5 text-sm font-medium text-navy-900">
                  <Icon name={row.icon} size={16} className="text-brand-600" />
                  {row.label}
                </span>
                <span className="text-sm text-muted">{row.timing}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold text-navy-900">Academic Excellence and Research</h2>
          <p className="mt-3 text-muted">
            At EWE, we foster a culture of continuous learning and academic inquiry. Our research
            initiatives drive innovation in English language pedagogy and student development.
          </p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {research.map((item) => (
            <div key={item.title} className="rounded-2xl border border-border p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <Icon name={item.icon} size={18} />
              </span>
              <h3 className="mt-4 text-base font-bold text-navy-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-slate-50 py-20">
        <div className="mx-auto grid max-w-6xl gap-0 overflow-hidden rounded-2xl border border-border bg-white shadow-sm lg:grid-cols-2">
          <div className="bg-navy-900 p-8 text-white sm:p-10">
            <h2 className="text-2xl font-extrabold">Get in Touch</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              Connect with our centralized admissions and administration office for inquiries
              regarding enrollment, campus tours, or general information.
            </p>
            <div className="mt-8 space-y-4 text-sm">
              <p className="flex items-start gap-3">
                <Icon name="pin" size={16} className="mt-0.5 text-brand-200" />
                <span>
                  <span className="block text-xs font-semibold uppercase text-white/50">HQ Address</span>
                  100 Academic Way, Education District, Metropolis, NY 10001
                </span>
              </p>
              <p className="flex items-start gap-3">
                <Icon name="phone" size={16} className="mt-0.5 text-brand-200" />
                <span>
                  <span className="block text-xs font-semibold uppercase text-white/50">Central Switchboard</span>
                  +1 (800) 555 0199
                </span>
              </p>
              <p className="flex items-start gap-3">
                <Icon name="mail" size={16} className="mt-0.5 text-brand-200" />
                <span>
                  <span className="block text-xs font-semibold uppercase text-white/50">General Inquiries</span>
                  admissions@ewe.edu
                </span>
              </p>
            </div>
          </div>

          <form onSubmit={onSubmit} className="space-y-5 p-8 sm:p-10">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Full Name" required>
                <Input placeholder="Jane Doe" {...register("fullName")} />
                {errors.fullName && <p className="mt-1.5 text-sm text-critical">{errors.fullName.message}</p>}
              </Field>
              <Field label="Email Address" required>
                <Input type="email" placeholder="jane@example.com" {...register("email")} />
                {errors.email && <p className="mt-1.5 text-sm text-critical">{errors.email.message}</p>}
              </Field>
            </div>
            <Field label="Select Campus of Interest" required>
              <Select defaultValue="" {...register("campus")}>
                <option value="" disabled>
                  Choose a location...
                </option>
                {campusOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
              {errors.campus && <p className="mt-1.5 text-sm text-critical">{errors.campus.message}</p>}
            </Field>
            <Field label="Message Details" required>
              <Textarea placeholder="Tell us how we can help..." {...register("message")} />
              {errors.message && <p className="mt-1.5 text-sm text-critical">{errors.message.message}</p>}
            </Field>
            <Button type="submit" className="w-full sm:w-auto">
              <Icon name="send" size={15} />
              Submit Inquiry
            </Button>
            {isSubmitSuccessful && (
              <p className="text-sm font-medium text-good">Thank you. Your inquiry has been received.</p>
            )}
            <p className="text-xs text-muted">
              Information submitted is secured under EWE Central Administration privacy protocols.
            </p>
          </form>
        </div>
      </section>

      <footer className="bg-navy-950 py-12 text-white/70">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 sm:grid-cols-4">
          <div>
            <p className="text-lg font-bold text-white">EWE School</p>
            <p className="mt-2 text-sm">
              Forging the leaders of tomorrow through rigorous academic standards and a commitment to
              comprehensive excellence across our secure multi campus network.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-200">Navigation</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>Home</li>
              <li>Classes</li>
              <li>Timings</li>
              <li>Contact Us</li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-200">Resources</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>Campus Locations</li>
              <li>Support Center</li>
              <li>Student Portal</li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-200">Legal</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>Privacy Policy</li>
              <li>Terms of Service</li>
              <li>Cookie Policy</li>
            </ul>
          </div>
        </div>
        <p className="mx-auto mt-10 max-w-6xl px-6 text-xs text-white/40">
          2024 EWE School. All rights reserved. Secure multi campus framework.
        </p>
      </footer>
    </div>
  );
}
