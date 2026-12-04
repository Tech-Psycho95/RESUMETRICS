// Made-up resumes of known quality, across careers, for tests/strengthScore.test.js.
const base = { fullName: 'Asha Rao', email: 'asha.rao@example.com', phone: '+91 90000 12345', headline: 'Sales Executive' }
const education = [{ degree: 'B.Com', institution: 'DAVV Indore', endDate: '2021' }]
const job = (bullets, extra = {}) => ({ role: 'Sales Executive', company: 'Nova Insurance', startDate: 'Jan 2022', endDate: 'Present', bullets, ...extra })
const filler = { other: ['hardworking', 'honest', 'punctual', 'fast learner', 'team player', 'sincere'] }

export const strong = {
  sales: {
    ...base,
    summary: 'Sales executive with four years in health insurance, growing and renewing a book of 400 customers through calls, field visits and careful CRM follow-up.',
    experience: [
      job(['Raised policy renewals by 18% by calling 400 customers before expiry', 'Sold 220 health policies in 2024, reaching 130% of the annual target', 'Trained 3 new executives on the CRM and cut their first-sale time from 6 weeks to 3', 'Built a referral list in Salesforce that brought 60 new enquiries a quarter']),
      job(['Handled billing of Rs 80,000 a day with zero cash differences over 18 months', 'Reduced queue time at the counter from 9 minutes to 4 by reorganising two tills', 'Won the store’s service award twice for resolving 30 complaints a month'], { role: 'Counter Staff', company: 'City Mart', startDate: 'Jun 2019', endDate: 'Dec 2021' })
    ],
    education, skills: { tools: ['CRM', 'Salesforce', 'Billing'], other: ['Field visits', 'Referral', 'Renewals'] }
  },
  nurse: {
    fullName: 'Meera Iyer', email: 'meera.iyer@example.com', phone: '+91 98200 12345', headline: 'Staff Nurse',
    summary: 'Staff nurse with three years on medical wards and an outpatient clinic, known for safer handovers, clear charting and training new nurses on the electronic record.',
    experience: [
      { role: 'Staff Nurse', company: 'City Care Hospital', startDate: 'Jun 2023', endDate: 'Present', bullets: ['Cared for 8 to 10 patients per shift on a 40-bed medical ward', 'Reduced missed handover items by 40% by introducing a bedside checklist', 'Trained 3 new nurses on the electronic medication chart within their first 2 weeks', 'Maintained a zero medication-error record across 14 months of night shifts'] },
      { role: 'Junior Nurse', company: 'Green Valley Clinic', startDate: 'Jul 2021', endDate: 'Dec 2022', bullets: ['Dressed wounds and gave injections to 25 outpatients a day', 'Prevented vaccine loss by keeping the cold chain register for 18 months', 'Cut patient waiting time from 35 to 20 minutes by preparing dressing trays in advance'] }
    ],
    education: [{ degree: 'B.Sc Nursing', institution: 'State Nursing College', endDate: '2021' }], certifications: ['Basic Life Support'],
    skills: { other: ['Medication chart', 'Wound dressing', 'Injections', 'Handover', 'Cold chain'] }
  }
}

// What most first drafts look like: duties, a few numbers.
export const ordinary = {
  teacher: {
    fullName: 'Rohit Das', email: 'rohit.das@example.com', phone: '+91 90000 22222', headline: 'Mathematics Teacher', summary: 'Mathematics teacher for secondary classes.',
    experience: [{ role: 'Mathematics Teacher', company: 'St. Mary’s School', startDate: 'Apr 2021', endDate: 'Present', bullets: ['Teaching mathematics to classes 8 to 10', 'Responsible for preparing question papers', 'Conducted weekend revision sessions for weaker students', 'Helped in organising the science fair'] }],
    education: [{ degree: 'B.Ed', institution: 'University of Pune', endDate: '2020' }], skills: { other: ['Lesson planning', 'Revision sessions', 'MS Excel', 'Communication'] }
  },
  fresher: {
    fullName: 'Nikhil Jain', email: 'nikhil.jain@example.com', phone: '+91 90000 33333', headline: 'Computer Engineering Student', summary: 'Final year student looking for a software internship.',
    experience: [], projects: [{ name: 'Library system', description: 'College project', techStack: ['Java', 'MySQL'], bullets: ['Built a library management system in Java with MySQL', 'Added barcode based book issue', 'Worked with a team of 3'] }],
    education: [{ degree: 'B.E. Computer', institution: 'Pune Institute', endDate: 'Expected 2027' }], skills: { languages: ['Java', 'MySQL', 'C', 'HTML', 'CSS'] }
  }
}

export const broken = {
  duties: { ...base, summary: '', education, experience: [job(['responsible for work', 'did sales', 'worked with team'])], skills: filler },
  emptyJob: { ...base, summary: '', education, experience: [job([])], skills: filler },
  noWork: { ...base, summary: '', education, experience: [], skills: filler },
  gibberish: { ...base, summary: 'asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf sales', education, experience: [job(['Led asdf 1', 'Built qwerty 2', 'Managed zzz 3'])], skills: { other: ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'] } },
  copied: { ...base, summary: '', education, experience: [job(Array(6).fill('Managed sales and improved 10% results'))], skills: { other: ['Sales', 'Sales', 'Sales', 'Sales', 'Sales', 'Sales'] } },
  contactOnly: { ...base, experience: [], education: [], skills: {} }
}
