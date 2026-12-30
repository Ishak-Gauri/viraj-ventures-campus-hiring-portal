"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ = [
  [
    "My internet disconnected during the test. What now?",
    "Keep the test tab open — answers are kept on your device and saved automatically when the connection returns. The timer keeps running.",
  ],
  [
    "What happens if I switch tabs or minimise the browser?",
    "The test window is monitored. Depending on the drive rules you either get a warning or your test is submitted immediately and you are logged out. Stay on the test page until you submit.",
  ],
  [
    "Can I change an answer?",
    "Yes, any time before you submit. Use the question palette or the review screen to go back to any question.",
  ],
  [
    "What happens when time runs out?",
    "Your saved answers are submitted automatically. You do not need to do anything.",
  ],
  [
    "Can I take the test again?",
    "No. Each candidate gets one attempt per drive. Contact the recruitment team if you faced a technical problem.",
  ],
  [
    "Which browsers are supported?",
    "Current versions of Chrome, Edge, Firefox and Safari on a laptop or desktop. Phones and tablets work, but a larger screen is recommended.",
  ],
  [
    "I made a mistake in my registration details.",
    "Contact your placement cell or the recruitment team; they can correct it for you.",
  ],
] as const;

export default function FAQAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const toggleFAQ = (index: number) => {
    setOpenIndex((currentIndex) => (currentIndex === index ? null : index));
  };

  return (
    <div className="divide-y divide-[#efe5d1]">
      {FAQ.map(([q, a], index) => {
        const isOpen = openIndex === index;

        return (
          <div key={q} className="group">
            <button
              type="button"
              onClick={() => toggleFAQ(index)}
              aria-expanded={isOpen}
              className={`flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-4 text-left text-[15px] font-medium text-ink transition-colors hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none ${
                isOpen ? "text-brand-800" : ""
              }`}
            >
              {q}

              <ChevronDown
                className={`h-4 w-4 shrink-0 text-stone-500 transition-transform duration-200 motion-reduce:transition-none ${
                  isOpen ? "rotate-180 text-brand-700" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {isOpen && (
              <p className="max-w-3xl px-6 pb-5 pt-1 text-sm leading-relaxed text-stone-600">
                {a}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
