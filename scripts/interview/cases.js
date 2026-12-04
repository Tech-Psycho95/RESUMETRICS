// Made-up candidates from five careers, to judge the mock interview's questions (scripts/interview/sample.mjs).
const person = (headline, experience, extra = {}) => ({ headline, summary: '', experience, projects: [], education: [], skills: {}, certifications: [], achievements: [], ...extra })
const job = (role, company, startDate, endDate, bullets) => ({ role, company, startDate, endDate, bullets })

export const CASES = [
  {
    id: 'nurse', who: 'Staff nurse applying for an ICU post', title: 'ICU Staff Nurse', company: 'Sunrise Hospital',
    resume: person('Staff Nurse', [
      job('Staff Nurse', 'City Care Hospital', 'Jun 2023', 'Present', ['Cared for 8 to 10 patients per shift on a medical ward', 'Trained 3 new nurses on the electronic medication chart', 'Reduced missed handover items by introducing a bedside checklist']),
      job('Junior Nurse', 'Green Valley Clinic', 'Jul 2021', 'Dec 2022', ['Gave injections and dressed wounds in the outpatient clinic', 'Kept the vaccine cold chain register'])
    ], { education: [{ degree: 'B.Sc Nursing', institution: 'State Nursing College', endDate: '2021' }], certifications: ['Basic Life Support'] }),
    jobText: 'ICU Staff Nurse at Sunrise Hospital\nCare for ventilated and unstable patients\nRespond quickly to deterioration and escalate\nAt least 2 years of nursing, ICU experience preferred\nACLS certification preferred\nWork rotating night shifts\nKeep families informed with care',
    vagueAnswer: 'We made a checklist and after that handovers were much better and everyone was happy with it.'
  },
  {
    id: 'teacher', who: 'School teacher applying for a coordinator role', title: 'Academic Coordinator', company: 'Lakeside School',
    resume: person('Mathematics Teacher', [
      job('Mathematics Teacher', 'St. Mary’s School', 'Apr 2020', 'Present', ['Taught mathematics to Classes 8 to 10', 'Raised the Class 10 pass rate from 82% to 94% over two years', 'Ran weekend revision sessions for weaker students', 'Led the school science and maths fair']),
      job('Home Tutor', 'Self-employed', 'Jun 2018', 'Mar 2020', ['Tutored 12 students in mathematics and physics'])
    ], { education: [{ degree: 'B.Ed', institution: 'University of Pune', endDate: '2019' }] }),
    jobText: 'Academic Coordinator at Lakeside School\nPlan the curriculum for Classes 6 to 10\nObserve and coach teachers\nHandle parent concerns about results\nTrack student progress with data\n5+ years of teaching, some leadership experience',
    vagueAnswer: 'I just worked harder with the students and gave them more practice, so the results improved.'
  },
  {
    id: 'sales', who: 'Insurance sales executive moving up', title: 'Senior Sales Executive', company: 'Bright Life Insurance',
    resume: person('Sales Executive', [
      job('Sales Executive', 'Nova Insurance', 'Mar 2024', 'Present', ['Sold health insurance policies to walk-in customers', 'Met monthly targets in 9 of the last 12 months', 'Raised policy renewals by 18% by calling customers before expiry']),
      job('Counter Staff', 'City Mart', 'Jan 2022', 'Jun 2022', ['Handled billing and cash at the front counter'])
    ], { education: [{ degree: 'B.Com', institution: 'DAVV Indore', endDate: '2021' }], skills: { other: ['CRM', 'Hindi', 'English'] } }),
    jobText: 'Senior Sales Executive at Bright Life Insurance\nSell term and health insurance\nBuild your own pipeline from referrals and field visits\nMentor two junior executives\nUse Salesforce to track every lead\n3+ years in insurance sales',
    vagueAnswer: 'We called people before their policy ended and renewals went up a lot.'
  },
  {
    id: 'engineer', who: 'Software engineer applying for a backend role', title: 'Backend Engineer', company: 'Ledgerline',
    resume: person('Software Engineer', [
      job('Software Engineer', 'Northwind Labs', 'Jul 2024', 'Present', ['Rewrote the billing service with typed APIs, cutting payment errors by 61%', 'Built a real-time analytics dashboard used by 12,000 weekly users', 'Mentored two interns through their first production launches']),
      job('Frontend Developer Intern', 'BrightPath Retail', 'Jan 2024', 'Jun 2024', ['Reduced the main bundle by 24% with route-level code splitting'])
    ], { skills: { languages: ['TypeScript', 'JavaScript'], frameworks: ['React', 'Node.js'], databases: ['PostgreSQL', 'Redis'] } }),
    jobText: 'Backend Engineer at Ledgerline\nBuild and run payment APIs in Go\nDesign PostgreSQL schemas for money movement\nUse Kafka for event processing\nOwn services on call, including incidents\n3+ years of backend experience',
    vagueAnswer: 'The old service had a lot of bugs so we rewrote it properly with types and the errors came down.'
  },
  {
    id: 'assistant', who: 'Office assistant applying to be an executive assistant', title: 'Executive Assistant', company: 'Meridian Group',
    resume: person('Office Assistant', [
      job('Office Assistant', 'Kapoor & Associates', 'Aug 2022', 'Present', ['Managed the calendar of two partners and scheduled client meetings', 'Arranged domestic travel and hotel bookings', 'Took minutes of the weekly partners’ meeting', 'Moved paper files into a shared drive']),
      job('Receptionist', 'Vista Clinic', 'Feb 2021', 'Jan 2022', ['Answered calls and booked appointments'])
    ], { skills: { tools: ['MS Office', 'Google Calendar', 'Tally'] } }),
    jobText: 'Executive Assistant to the Managing Director at Meridian Group\nOwn the MD’s calendar across time zones\nPrepare board meeting packs and minutes\nHandle confidential information\nArrange international travel and visas\n4+ years supporting senior leaders',
    vagueAnswer: 'I manage the calendar and if there is a clash I adjust it and inform everyone.'
  }
]
