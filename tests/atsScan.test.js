import assert from 'node:assert/strict'
import { scanDraftResume, scanUploadedResume } from '../src/utils/atsScan.js'

const resume = {
  fullName: 'Asha Rao',
  headline: 'Frontend Developer',
  email: 'asha@mail.com',
  phone: '+91 98765 43210',
  location: 'Pune',
  summary: 'Frontend Developer with four years building React dashboards and a shared component library used by six product teams across the company.',
  skills: { languages: ['JavaScript', 'TypeScript', 'CSS'], frameworks: ['React', 'Next.js'], tools: ['Git', 'Figma'] },
  experience: [{ role: 'Frontend Developer', company: 'Acme', startDate: 'Jan 2022', endDate: 'Present', bullets: ['Built a React component library used by 6 teams', 'Cut bundle size 30% with code splitting'] }],
  projects: [{ name: 'Shop', description: 'A React shop', bullets: ['Built a store with 40 products'], techStack: ['React'] }],
  education: [{ degree: 'B.Tech Computer Science', institution: 'COEP', endDate: '2027' }]
}

const safe = scanDraftResume(resume, {
  template: { layout: 'single-column', atsProfile: { columns: false, contactInBody: true }, defaultTheme: { fontFamily: 'Arial, sans-serif' } },
  pages: 1,
  text: 'Asha Rao asha@mail.com Frontend Developer Summary Experience Projects Education Skills'
})
assert.equal(safe.groups.find(group => group.id === 'layout').rules.find(rule => rule.id === 'L1').status, 'pass')
assert.equal(safe.groups.find(group => group.id === 'file').rules.find(rule => rule.id === 'F3').status, 'pass')

const unsafe = scanDraftResume(resume, {
  template: { layout: 'single-column', atsProfile: { columns: true, contactInBody: true }, defaultTheme: { fontFamily: 'Arial, sans-serif' } },
  pages: 3,
  text: 'Asha Rao asha@mail.com Frontend Developer Summary Experience Projects Education Skills'
})
assert.equal(unsafe.groups.find(group => group.id === 'layout').rules.find(rule => rule.id === 'L1').status, 'fail')
assert.equal(unsafe.groups.find(group => group.id === 'file').rules.find(rule => rule.id === 'F3').status, 'fail')

const uploaded = scanUploadedResume(resume, {
  metadata: { fileType: 'pdf', rawCharCount: 1200, totalPages: 1 },
  fileName: 'Asha-Rao-Resume.pdf',
  text: 'Asha Rao\nSummary\nExperience\nProjects\nEducation\nSkills'
})
assert.equal(uploaded.complete, false, 'uploaded scoring must not claim layout is verified')
assert.equal(uploaded.qualified, false, 'unknown required formatting checks prevent ATS-ready status')
assert.ok(uploaded.dimensions.find(dimension => dimension.id === 'formatting').checked < uploaded.dimensions.find(dimension => dimension.id === 'formatting').total)

console.log('atsScan: ok')
