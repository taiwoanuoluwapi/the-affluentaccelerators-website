export const originalForms=[
  {
    "slug": "free-business-audit",
    "source_form": "free-business-audit",
    "title": "Get a Free Business Audit",
    "legacy_expected": [
      "focus",
      "example"
    ],
    "fields": [
      {
        "id": "unified-name",
        "label": "Your Full Name",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Adebayo Adeleke",
        "contact_key": "name"
      },
      {
        "id": "unified-business",
        "label": "Business Name",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Kora Logistics & Distribution",
        "contact_key": "company"
      },
      {
        "id": "unified-whatsapp",
        "label": "WhatsApp Number (Where we send your audit / follow-up)",
        "type": "phone",
        "required": true,
        "placeholder": "+234 800 000 0000",
        "contact_key": "phone"
      },
      {
        "id": "unified-email",
        "label": "Work Email Address",
        "type": "email",
        "required": true,
        "placeholder": "name@business.com",
        "contact_key": "email"
      },
      {
        "id": "unified-industry",
        "label": "Industry / Sector",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Agriculture & Agribusiness",
          "Automotive & Mechanics (Garages, Diagnostics, Fleet Maintenance)",
          "Banking, Financial Services & FinTech",
          "Beauty, Hairdressing & Makeup (Salons, Spas, MUAs, Barbers)",
          "Construction, Real Estate & Infrastructure",
          "Consumer Goods & FMCG",
          "Creative Arts, Media & Entertainment",
          "Education, Training & EdTech",
          "Electrical, Energy & Skilled Trades (Electricians, Solar, Inverters, Plumbers)",
          "Energy, Oil & Gas, Renewables & Utilities",
          "Healthcare, Pharmaceuticals & Medical",
          "Hospitality, Tourism, Food & Restaurants",
          "Legal, Accounting & Professional Services",
          "Logistics, Supply Chain, Freight & Transport",
          "Manufacturing & Industrial Production",
          "Marketing, Advertising & Public Relations",
          "Non-Profit, NGO & Social Development",
          "Photography, Videography & Creative Studios",
          "Retail, Wholesale, Import & Export",
          "Technical Services & Appliance Repair (Technicians, HVAC, Electronics)",
          "Technology, Software & Telecommunications",
          "Other / Multi-Sector Enterprise"
        ],
        "option_labels": [
          "Agriculture & Agribusiness",
          "Automotive & Mechanics (Garages, Diagnostics, Fleet Maintenance)",
          "Banking, Financial Services & FinTech",
          "Beauty, Hairdressing & Makeup (Salons, Spas, MUAs, Barbers)",
          "Construction, Real Estate & Infrastructure",
          "Consumer Goods & FMCG",
          "Creative Arts, Media & Entertainment",
          "Education, Training & EdTech",
          "Electrical, Energy & Skilled Trades (Electricians, Solar, Inverters, Plumbers)",
          "Energy, Oil & Gas, Renewables & Utilities",
          "Healthcare, Pharmaceuticals & Medical",
          "Hospitality, Tourism, Food & Restaurants",
          "Legal, Accounting & Professional Services",
          "Logistics, Supply Chain, Freight & Transport",
          "Manufacturing & Industrial Production",
          "Marketing, Advertising & Public Relations",
          "Non-Profit, NGO & Social Development",
          "Photography, Videography & Creative Studios",
          "Retail, Wholesale, Import & Export",
          "Technical Services & Appliance Repair (Technicians, HVAC, Electronics)",
          "Technology, Software & Telecommunications",
          "Other / Multi-Sector Enterprise"
        ],
        "default_option": ""
      },
      {
        "id": "unified-stage",
        "label": "Current Stage of Business",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Idea / Early Pre-Revenue",
          "Early-Stage Generating First Sales",
          "Consistent Revenue ($10k - $100k/yr)",
          "Scaling SME ($100k - $1M/yr)",
          "Established Enterprise ($1M+ ARR)"
        ],
        "option_labels": [
          "Idea / Early Pre-Revenue",
          "Early-Stage Generating First Sales",
          "Consistent Revenue ($10k - $100k/yr)",
          "Scaling SME ($100k - $1M/yr)",
          "Established Enterprise ($1M+ ARR)"
        ],
        "default_option": "Idea / Early Pre-Revenue"
      },
      {
        "id": "unified-location",
        "label": "Business Location",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Lagos, Nigeria"
      },
      {
        "id": "unified-team-size",
        "label": "Team Size / Employees",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "1 Person (Solo Founder / Specialist)",
          "2 – 5 Employees (Micro Enterprise)",
          "6 – 20 Employees (Growing Team)",
          "21 – 50 Employees (Established SME)",
          "51 – 200 Employees (Mid-Market)",
          "200+ Employees (Enterprise / Group)"
        ],
        "option_labels": [
          "1 Person (Solo Founder / Specialist)",
          "2 – 5 Employees (Micro Enterprise)",
          "6 – 20 Employees (Growing Team)",
          "21 – 50 Employees (Established SME)",
          "51 – 200 Employees (Mid-Market)",
          "200+ Employees (Enterprise / Group)"
        ],
        "default_option": "6 – 20 Employees (Growing Team)"
      },
      {
        "id": "unified-website",
        "label": "Web or Social URL",
        "type": "text",
        "required": true,
        "placeholder": "e.g. https://company.com or @handle"
      },
      {
        "id": "unified-desc",
        "label": "What does your business do and how do you make money?",
        "type": "textarea",
        "required": true,
        "placeholder": "Briefly explain your primary product/service, your target customer, and current pricing or delivery model..."
      },
      {
        "id": "unified-struggles",
        "label": "Where are you currently stuck or what are you struggling with?",
        "type": "textarea",
        "required": true,
        "placeholder": "Be open: e.g. Customer acquisition has stalled, unit economics aren't working, operations are chaotic without SOPs, cash flow leakage, team delegation issues..."
      },
      {
        "id": "unified-goal",
        "label": "Your #1 Priority or Growth Goal in Next 90 Days",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Double client retainers, fix delivery bottleneck"
      },
      {
        "id": "unified-doc-file",
        "label": "Company Profile / Pitch Deck / Diagnostic Brief (PDF, Optional)",
        "type": "file",
        "required": false,
        "placeholder": ""
      }
    ]
  },
  {
    "slug": "career-application",
    "source_form": "analyst-application",
    "title": "Application: Business Consultant/Analyst",
    "legacy_expected": [
      "path",
      "background",
      "example",
      "hours"
    ],
    "fields": [
      {
        "id": "analyst-name",
        "label": "Full Name",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Amina Bello",
        "contact_key": "name"
      },
      {
        "id": "analyst-email",
        "label": "Email Address",
        "type": "email",
        "required": true,
        "placeholder": "amina@example.com",
        "contact_key": "email"
      },
      {
        "id": "analyst-phone",
        "label": "Phone Number (WhatsApp Active)",
        "type": "phone",
        "required": true,
        "placeholder": "+234 812 000 0000",
        "contact_key": "phone"
      },
      {
        "id": "analyst-location",
        "label": "Location / City of Residence",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Lagos, Abuja, Port Harcourt"
      },
      {
        "id": "analyst-qualification",
        "label": "Highest Educational Qualification",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Undergraduate (In Progress)",
          "Bachelor's Degree (B.Sc / B.A / B.Tech)",
          "Master's Degree (M.Sc / MBA)",
          "HND / Polytechnic Diploma",
          "Doctorate or Professional License"
        ],
        "option_labels": [
          "Undergraduate (In Progress)",
          "Bachelor's Degree (B.Sc / B.A / B.Tech)",
          "Master's Degree (M.Sc / MBA)",
          "HND / Polytechnic Diploma",
          "Doctorate or Professional License"
        ],
        "default_option": "Undergraduate (In Progress)"
      },
      {
        "id": "analyst-occupation",
        "label": "Current Occupation / Role",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Business Analyst, Accountant, Graduate"
      },
      {
        "id": "analyst-why",
        "label": "Why do you want to become a business consultant/analyst?",
        "type": "textarea",
        "required": true,
        "placeholder": "Tell us your motivation, transition goals, or career ambitions..."
      },
      {
        "id": "analyst-interest",
        "label": "What interests you most about business strategy and analysis?",
        "type": "textarea",
        "required": true,
        "placeholder": "e.g. Deconstructing financial models, solving operating friction, client consulting..."
      },
      {
        "id": "analyst-goals",
        "label": "What do you hope to achieve after completing the 90-day programme?",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Secure a top consulting role, advise business clients, scale my firm"
      },
      {
        "id": "analyst-commitment",
        "label": "Available to commit to the 90-day schedule?",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Yes, fully available",
          "Yes, with flexible evening/weekend sessions"
        ],
        "option_labels": [
          "Yes, fully available",
          "Yes, with flexible evening/weekend sessions"
        ],
        "default_option": "Yes, fully available"
      },
      {
        "id": "analyst-investment",
        "label": "Ready to make the ₦175,000 investment?",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Yes - Ready upon acceptance",
          "Yes - Seeking installment plan",
          "Need to discuss details first"
        ],
        "option_labels": [
          "Yes - Ready upon acceptance",
          "Yes - Seeking installment plan",
          "Need to discuss details with admissions"
        ],
        "default_option": "Yes - Ready upon acceptance"
      },
      {
        "id": "analyst-source",
        "label": "How did you hear about us?",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Official Poster / Flyer",
          "LinkedIn",
          "Referral / Professional Colleague",
          "Instagram / Social Media",
          "Direct Web Search"
        ],
        "option_labels": [
          "Official Poster / Flyer",
          "LinkedIn",
          "Referral / Professional Colleague",
          "Instagram / Social Media",
          "Direct Web Search"
        ],
        "default_option": "Official Poster / Flyer"
      },
      {
        "id": "analyst-cv-file",
        "label": "Upload CV / Professional Profile (PDF) (Recommended)",
        "type": "file",
        "required": false,
        "placeholder": ""
      }
    ]
  },
  {
    "slug": "internship-application",
    "source_form": "internship-application",
    "title": "Application: Internship & Fellowship",
    "legacy_expected": [],
    "fields": [
      {
        "id": "internship-name",
        "label": "Full Name",
        "type": "text",
        "required": true,
        "placeholder": "e.g. David Eze",
        "contact_key": "name"
      },
      {
        "id": "internship-email",
        "label": "Email Address",
        "type": "email",
        "required": true,
        "placeholder": "david@example.com",
        "contact_key": "email"
      },
      {
        "id": "internship-phone",
        "label": "Phone / WhatsApp Number",
        "type": "phone",
        "required": true,
        "placeholder": "+234 800 000 0000",
        "contact_key": "phone"
      },
      {
        "id": "internship-location",
        "label": "Location",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Lagos, Nigeria"
      },
      {
        "id": "internship-education",
        "label": "Educational Background",
        "type": "text",
        "required": true,
        "placeholder": "e.g. B.Sc Finance / Final Year Law / NYSC"
      },
      {
        "id": "internship-occupation",
        "label": "Current Occupation",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Student, Corp Member, Early Career"
      },
      {
        "id": "internship-preferred-role",
        "label": "Preferred Role",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Business Development Manager Trainee",
          "Executive Assistant Intern",
          "Social Media Manager Trainee",
          "Business Research Associate",
          "Business Analyst Intern",
          "Consulting Associate",
          "Marketing & Growth Associate",
          "Operations & Project Support",
          "Research & Strategy Fellow"
        ],
        "option_labels": [
          "Certified Business Development Manager (Actively Hiring)",
          "Certified Executive Assistant (Actively Hiring)",
          "Certified Social Media Manager (Actively Hiring)",
          "Business Research Associate",
          "Business Analyst Intern",
          "Consulting Associate",
          "Marketing & Growth Associate",
          "Operations & Project Support",
          "Research & Strategy Fellow"
        ],
        "default_option": "Business Development Manager Trainee"
      },
      {
        "id": "internship-skills",
        "label": "Relevant Skills",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Financial modeling, Excel, Writing, Research"
      },
      {
        "id": "internship-availability",
        "label": "Weekly Availability",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Full-Time (40 hrs/wk)",
          "Part-Time (20 hrs/wk)",
          "Hybrid Project-Based"
        ],
        "option_labels": [
          "Full-Time (40 hrs/wk)",
          "Part-Time (20 hrs/wk)",
          "Hybrid Project-Based"
        ],
        "default_option": "Full-Time (40 hrs/wk)"
      },
      {
        "id": "internship-experience",
        "label": "Previous Experience (Brief Summary)",
        "type": "textarea",
        "required": false,
        "placeholder": "List any internships, university leadership, projects, or work history..."
      },
      {
        "id": "internship-why",
        "label": "Why are you interested in joining The Affluentaccelerators?",
        "type": "textarea",
        "required": true,
        "placeholder": "What attracts you to our consulting and accelerator approach?..."
      },
      {
        "id": "internship-learn",
        "label": "What do you hope to learn?",
        "type": "text",
        "required": true,
        "placeholder": "e.g. How to diagnose businesses, master market analysis"
      },
      {
        "id": "internship-cv-file",
        "label": "Upload CV / Resume (PDF)",
        "type": "file",
        "required": false,
        "placeholder": "",
        "alternative_field": "internship-portfolio"
      },
      {
        "id": "internship-portfolio",
        "label": "LinkedIn or Portfolio Link (Optional)",
        "type": "url",
        "required": false,
        "placeholder": "https://linkedin.com/in/yourprofile"
      }
    ]
  },
  {
    "slug": "advisory-enquiry",
    "source_form": "consulting-inquiry",
    "title": "Consulting inquiry",
    "legacy_expected": [
      "service",
      "goal",
      "tried"
    ],
    "fields": [
      {
        "id": "consulting-track",
        "label": "Are you looking for a one-time free audit or a paid in-depth strategy & review?",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Paid In-Depth Strategy & Review",
          "One-Time Free Audit"
        ],
        "option_labels": [
          "Paid In-Depth Strategy & Review (Comprehensive Strategy & Executive Advisory)",
          "One-Time Free Audit (Personalized Video / Voice Review via WhatsApp within 24h)"
        ],
        "default_option": "Paid In-Depth Strategy & Review"
      },
      {
        "id": "consulting-name",
        "label": "Full Name",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Olumide Adeleke",
        "contact_key": "name"
      },
      {
        "id": "consulting-business",
        "label": "Business Name",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Apex Industrial Group",
        "contact_key": "company"
      },
      {
        "id": "consulting-email",
        "label": "Work Email Address",
        "type": "email",
        "required": true,
        "placeholder": "olumide@company.com",
        "contact_key": "email"
      },
      {
        "id": "consulting-phone",
        "label": "Phone / WhatsApp Number",
        "type": "phone",
        "required": true,
        "placeholder": "+234 800 000 0000",
        "contact_key": "phone"
      },
      {
        "id": "consulting-location",
        "label": "Business Location",
        "type": "text",
        "required": true,
        "placeholder": "e.g. Lagos, Nigeria"
      },
      {
        "id": "consulting-team-size",
        "label": "Team Size",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "1 Person (Solo Founder)",
          "2 – 5 Employees",
          "6 – 20 Employees",
          "21 – 50 Employees",
          "51 – 200 Employees",
          "200+ Employees"
        ],
        "option_labels": [
          "1 Person (Solo Founder)",
          "2 – 5 Employees",
          "6 – 20 Employees",
          "21 – 50 Employees",
          "51 – 200 Employees",
          "200+ Employees"
        ],
        "default_option": "6 – 20 Employees"
      },
      {
        "id": "consulting-website",
        "label": "Web or Social URL",
        "type": "text",
        "required": true,
        "placeholder": "e.g. https://... or @handle"
      },
      {
        "id": "consulting-industry",
        "label": "Industry",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Agriculture & Agribusiness",
          "Automotive & Mechanics (Garages, Diagnostics, Fleet Maintenance)",
          "Banking, Financial Services & FinTech",
          "Beauty, Hairdressing & Makeup (Salons, Spas, MUAs, Barbers)",
          "Construction, Real Estate & Infrastructure",
          "Consumer Goods & FMCG",
          "Creative Arts, Media & Entertainment",
          "Education, Training & EdTech",
          "Electrical, Energy & Skilled Trades (Electricians, Solar, Inverters, Plumbers)",
          "Energy, Oil & Gas, Renewables & Utilities",
          "Healthcare, Pharmaceuticals & Medical",
          "Hospitality, Tourism, Food & Restaurants",
          "Legal, Accounting & Professional Services",
          "Logistics, Supply Chain, Freight & Transport",
          "Manufacturing & Industrial Production",
          "Marketing, Advertising & Public Relations",
          "Non-Profit, NGO & Social Development",
          "Photography, Videography & Creative Studios",
          "Retail, Wholesale, Import & Export",
          "Technical Services & Appliance Repair (Technicians, HVAC, Electronics)",
          "Technology, Software & Telecommunications",
          "Other / Multi-Sector Enterprise"
        ],
        "option_labels": [
          "Agriculture & Agribusiness",
          "Automotive & Mechanics (Garages, Diagnostics, Fleet Maintenance)",
          "Banking, Financial Services & FinTech",
          "Beauty, Hairdressing & Makeup (Salons, Spas, MUAs, Barbers)",
          "Construction, Real Estate & Infrastructure",
          "Consumer Goods & FMCG",
          "Creative Arts, Media & Entertainment",
          "Education, Training & EdTech",
          "Electrical, Energy & Skilled Trades (Electricians, Solar, Inverters, Plumbers)",
          "Energy, Oil & Gas, Renewables & Utilities",
          "Healthcare, Pharmaceuticals & Medical",
          "Hospitality, Tourism, Food & Restaurants",
          "Legal, Accounting & Professional Services",
          "Logistics, Supply Chain, Freight & Transport",
          "Manufacturing & Industrial Production",
          "Marketing, Advertising & Public Relations",
          "Non-Profit, NGO & Social Development",
          "Photography, Videography & Creative Studios",
          "Retail, Wholesale, Import & Export",
          "Technical Services & Appliance Repair (Technicians, HVAC, Electronics)",
          "Technology, Software & Telecommunications",
          "Other / Multi-Sector Enterprise"
        ],
        "default_option": ""
      },
      {
        "id": "consulting-stage",
        "label": "Business Size or Stage",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Early Traction (1-10 Employees)",
          "Growing SME (11-50 Employees)",
          "Mid-Market Enterprise (50-250 Employees)",
          "Corporate / Established Organization"
        ],
        "option_labels": [
          "Early Traction (1-10 Employees)",
          "Growing SME (11-50 Employees)",
          "Mid-Market (50-250 Employees)",
          "Corporate / Established"
        ],
        "default_option": "Early Traction (1-10 Employees)"
      },
      {
        "id": "consulting-desc",
        "label": "What does your business currently do?",
        "type": "textarea",
        "required": true,
        "placeholder": "Briefly describe your commercial product, service, and primary target market..."
      },
      {
        "id": "consulting-challenge",
        "label": "What challenges are you looking to solve?",
        "type": "textarea",
        "required": true,
        "placeholder": "e.g. Cash flow leakage, stalled customer acquisition, operational bottlenecks..."
      },
      {
        "id": "consulting-support",
        "label": "What kind of support are you interested in?",
        "type": "select",
        "required": true,
        "placeholder": "",
        "options": [
          "Business Strategy & Advisory",
          "Business Analysis & Research Diagnostic",
          "Business Development & Growth",
          "Operations & Systems Optimization",
          "Founder Business Acceleration",
          "Comprehensive Enterprise Advisory"
        ],
        "option_labels": [
          "Business Strategy & Advisory",
          "Business Analysis & Research Diagnostic",
          "Business Development & Growth",
          "Operations & Systems Optimization",
          "Founder Business Acceleration (1-on-1 Founder & Business Scaling)",
          "Comprehensive Enterprise Advisory"
        ],
        "default_option": "Business Strategy & Advisory"
      },
      {
        "id": "consulting-notes",
        "label": "Additional Information (Optional)",
        "type": "text",
        "required": false,
        "placeholder": "Any timelines, specific requirements, or background context"
      },
      {
        "id": "consulting-doc-file",
        "label": "Company Profile / Pitch Deck / Brief (PDF, Optional)",
        "type": "file",
        "required": false,
        "placeholder": ""
      }
    ]
  }
];
