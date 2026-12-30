// Approved design examples. Only used in isolated test databases.
const exampleRecords: [string, any][] = [
  [
    "content",
    {
      slug: "home",
      title: "Build a business that can grow beyond you.",
      description:
        "We help you win clients, give your team clear responsibilities and put the way you work into a playbook others can follow.",
      kind: "page",
      event_slug: "capital-conversations",
      product_slug: "the-ceos-playbook",
      form_slug: "free-business-audit",
      button: "Get a free audit",
    },
  ],
  [
    "forms",
    {
      slug: "free-business-audit",
      title: "Where are you losing sales?",
      description:
        "Tell us about one problem you want to solve. Start with a recent enquiry and what happened next.",
      fields: [
        {
          id: "focus",
          label: "What needs attention first?",
          type: "select",
          options: [
            "Following up on proposals",
            "Finding customers",
            "Closing sales",
            "Operations",
            "Team performance",
            "Other",
          ],
          required: true,
        },
        {
          id: "example",
          label: "What happened recently?",
          type: "textarea",
          required: true,
        },
      ],
    },
  ],
  [
    "forms",
    {
      slug: "sales-follow-up",
      title: "How do you keep a lead warm?",
      description: "Help us choose what to cover in our next sales workshop.",
      unlisted: true,
      fields: [
        {
          id: "followup",
          label: "When do you follow up on a proposal?",
          type: "select",
          options: [
            "Within a day",
            "After two or three days",
            "After a week",
            "Only when the client replies",
          ],
          required: true,
        },
        { id: "issue", label: "What gets in the way?", type: "textarea" },
      ],
    },
  ],
  [
    "forms",
    {
      slug: "programme-interest",
      title: "Register your interest",
      description: "Tell us which skills you want to develop.",
      fields: [
        {
          id: "track",
          label: "Choose a track",
          type: "select",
          options: [
            "Executive assistant",
            "Business development",
            "Social media",
          ],
          required: true,
        },
      ],
    },
  ],
  [
    "events",
    {
      slug: "capital-conversations",
      title: "How to build an investable business from scratch",
      category: "The Capital Conversations",
      description:
        "What would an investor want to see in your sales records, costs and team? Bring one question about your business.",
      start_at: "2027-01-14T18:30:00Z",
      end_at: "2027-01-14T20:00:00Z",
      timezone: "Africa/Lagos",
      registration_open: true,
      venue: "Google Meet · Preview",
      recurrence: { frequency: "weekly", interval: 2, count: 2 },
      capacity: 60,
      registration_fields: [
        {
          id: "ask",
          label: "What would you like to ask the host?",
          type: "textarea",
        },
      ],
    },
  ],
  [
    "products",
    {
      slug: "the-ceos-playbook",
      title: "The CEOs Playbook",
      description:
        "A 523-page physical reference for business owners. Use over 1,000 diagnostic questions and 50+ practical tools to create routines your team can follow.",
      kind: "physical",
      price_minor: 10000000,
      delivery_minor: 400000,
      stock_quantity: 24,
      available: true,
    },
  ],
  [
    "booking-types",
    {
      slug: "introductory-call",
      title: "Let’s talk about your business.",
      description:
        "Pick a time to discuss one business issue with Fulfilment Taiwo.",
      duration_minutes: 30,
      timezone: "Africa/Lagos",
      availability: [1, 3, 5].map((weekday) => ({
        weekday,
        start: "09:00",
        end: "15:00",
      })),
    },
  ],
  ...[
    [
      "executive-assistant",
      "Executive assistant",
      "Manage calendars, prepare meeting notes and follow through on decisions.",
    ],
    [
      "business-development",
      "Business development",
      "Find prospects, qualify enquiries and manage a sales pipeline.",
    ],
    [
      "social-media",
      "Social media",
      "Plan, write and evaluate content for a business audience.",
    ],
  ].map(([slug, title, description]): [string, any] => [
    "content",
    {
      kind: "programme",
      slug,
      title,
      description,
      body: "Talent Development Programme",
      form_slug: "programme-interest",
    },
  ]),
];

// Publish form dependencies before website links in the isolated fixture.
export const examples=exampleRecords.sort((a,b)=>Number(b[0]==="forms")-Number(a[0]==="forms"));
