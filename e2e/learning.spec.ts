import { test, expect } from '@playwright/test';
import path from 'node:path';
import catalogSnapshot from '../src/server/services/learning/providers/catalogSnapshot.json';

test.use({storageState:process.env.E2E_STORAGE_STATE_PATH});
test('course discovery shows two filters and restores extra filters from saved searches', async ({page}, info) => {
  await page.goto('/dashboard/courses');
  const form = page.getByRole('form', {name: 'Course search'});
  const language = form.getByLabel('Language', {exact: true});
  const apply = form.getByRole('button', {name: 'Apply filters'});
  await expect(form.getByRole('searchbox')).toBeVisible();
  await expect(form.getByRole('combobox')).toHaveCount(2);
  await expect(language).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await form.screenshot({path: info.outputPath('course-filters.png')});

  await form.getByText('More filters', {exact: true}).press('Enter');
  await language.fill('en');
  await apply.click();
  await expect(page).toHaveURL(url => url.searchParams.get('language') === 'en');
  await page.reload();
  await expect(language).toBeVisible();
  await expect(language).toHaveValue('en');

  await language.fill('');
  await apply.click();
  await expect(page).toHaveURL(url => !url.searchParams.get('language'));
  await expect(form.getByRole('combobox')).toHaveCount(2);
  await page.goto('/dashboard/courses?view=recommended&skill=SQL');
  await expect(form.getByLabel('Target skill')).toHaveValue('SQL');
  await expect(form.getByRole('combobox', {name: 'Saved job'})).toBeVisible();
});

test('R1 provider filters distinguish free curricula from a provider-issued certificate',async({page})=>{
  await page.goto('/dashboard/courses');
  const provider=page.getByRole('combobox',{name:'Provider',exact:true});
  const price=page.getByRole('combobox',{name:'Price and credential',exact:true});
  const apply=page.getByRole('button',{name:'Apply filters'});
  await provider.selectOption('Microsoft');
  await price.selectOption('free');
  await apply.click();
  const curricula=catalogSnapshot['microsoft-beginner-curricula'].filter(item=>item.state==='verified');
  await expect(page.getByText(curricula.length+' results',{exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Opens Microsoft'}).first()).toHaveAttribute('href',/^https:\/\/github\.com\/microsoft\//);
  await provider.selectOption('Python Software Foundation');
  await price.selectOption('free_certificate');
  await apply.click();
  await expect(page.getByRole('heading',{name:'No matching offerings'})).toBeVisible();
  await provider.selectOption('Hugging Face');
  await apply.click();
  const [agents]=catalogSnapshot['hugging-face-agents'];
  await page.getByRole('link',{name:agents.title,exact:true}).click();
  await expect(page.getByRole('heading',{level:1,name:agents.title,exact:true})).toBeVisible();
  await expect(page.getByRole('link',{name:'Opens Hugging Face'})).toHaveAttribute('href',agents.url);
  await expect(page.getByText(/Free to learn.*Issuer Hugging Face/)).toBeVisible();
  await expect(page.getByText(agents.details.prerequisites,{exact:true})).toBeVisible();
});

test('external discovery, self-reported progress and confirmed résumé insertion',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  const library='/api/user/learning/library';
  // Each project reuses the isolated account. Reset only this synthetic course's tracking.
  const initial=await page.request.get(library);expect(initial.status()).toBe(200);
  for(const row of (await initial.json()).tracking) {
    const removed=await page.request.post('/api/user/learning/tracking',{data:{action:'remove',confirmed:true,revision:row.revision,itemId:row.item_id}});
    expect(removed.status()).toBe(200);
  }
  const existingResumes=await (await page.request.get('/api/user/resumes')).json();
  if(!existingResumes.resumes.length) {
    const res=await page.request.post('/api/user/resumes/versions',{data:{resumeData:{personalInfo:{fullName:'Synthetic learning candidate'},certifications:[]},changeSummary:'Browser fixture'}});
    expect(res.ok()).toBeTruthy();
  }
  await page.goto('/dashboard/courses');
  await expect(page.getByRole('heading',{name:'Course discovery'})).toBeVisible();
  const price=page.getByLabel('Price and credential');
  for(const kind of ['free_certificate','paid_certificate']){
    await price.selectOption(kind);await page.getByRole('button',{name:'Apply filters'}).click();
    await expect(page).toHaveURL(new RegExp('price='+kind));
    await expect(page.getByRole('status').filter({hasText:/results?/}).first()).toBeVisible();
  }
  await price.selectOption('');await page.getByRole('searchbox').fill('Databases and SQL');await page.getByRole('button',{name:'Apply filters'}).click();
  await page.getByRole('link',{name:'Databases and SQL',exact:true}).click();
  await expect(page.getByRole('link',{name:'Opens Software Carpentry'})).toHaveAttribute('href','https://swcarpentry.github.io/sql-novice-survey/');
  await page.getByRole('button',{name:'Save course',exact:true}).click();await expect(page.getByRole('button',{name:'Unsave'})).toBeVisible();
  await page.getByRole('button',{name:'Start learning',exact:true}).click();await expect(page.getByText('In progress',{exact:true})).toBeVisible();
  await page.getByText('Report a problem',{exact:true}).click();await page.getByRole('button',{name:'Send report'}).click();
  await page.getByText('Mark completed',{exact:true}).click();await page.getByLabel('Completion date').fill('2024-02-10');await page.getByLabel('I completed this learning activity.').check();
  await page.getByRole('button',{name:'Record completion'}).click();await expect(page.getByText('Completed (self-reported)',{exact:true})).toBeVisible();
  await page.getByRole('navigation',{name:'Learning'}).getByRole('link',{name:'My Learning'}).click();
  await page.getByText('Record an earned external credential',{exact:true}).click();
  const title='Synthetic course credential '+info.project.name;
  await page.getByLabel('Certification name').fill(title);await page.getByLabel('Issuing organization',{exact:true}).fill('Synthetic external issuer');
  const form=page.locator('form').filter({has:page.getByLabel('Certification name')});
  await form.getByLabel('Completion date').fill('2024-02-10');await form.getByRole('checkbox').check();await form.getByRole('button').click();
  const card=page.getByRole('article').filter({has:page.getByRole('heading',{name:title,exact:true})});
  await card.getByText('Add to résumé',{exact:true}).click();await card.getByLabel('Choose a saved résumé').selectOption({index:1});
  await card.getByRole('button',{name:'Preview entry'}).click();await expect(card.getByText(title+' · Synthetic external issuer · 2024-02-10')).toBeVisible();
  await card.getByRole('button',{name:'Confirm addition to this résumé'}).click();await expect(card.getByText('Added to your selected résumé.')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await page.screenshot({path:path.join(info.outputDir,'my-learning.png')});
  await page.goto('/dashboard/courses?view=recommended&skill=SQL');
  await expect(page.getByRole('heading',{name:'Recommended learning'})).toBeVisible();
  await page.goto('/dashboard/courses?view=recommended');
  await expect(page.getByRole('heading',{name:'Skill-gap analysis'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Current learning progress & next steps'})).toBeVisible();
  if(info.project.name.includes('1440')) await page.setViewportSize({width:1366,height:768});
  await page.screenshot({path:path.join(info.outputDir,'recommendations.png')});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  const recApi=await page.request.get('/api/user/learning/recommendations?mode=career');
  expect(recApi.ok()).toBeTruthy();
  const planBody=await recApi.json();
  expect(planBody.performance.catalogSize).toBeGreaterThanOrEqual(302);
  expect(Array.isArray(planBody.categories)).toBeTruthy();
  expect(errors).toEqual([]);
});

test('guest and retired HTTP routes return the correct status',async({playwright,baseURL})=>{
  const guest=await playwright.request.newContext({baseURL,storageState:{cookies:[],origins:[]}});
  try{
    for(const url of ['/api/learning/items','/api/user/learning/library']) expect((await guest.get(url)).status()).toBe(401);
    expect((await guest.get('/api/certificates?code=synthetic')).status()).toBe(410);
    expect((await guest.get('/skills/certificate/synthetic')).status()).toBe(404);
  }finally{await guest.dispose();}
});

test('an authenticated reviewer can resolve a catalog report',async({page})=>{
  const list=await page.request.get('/api/learning/items?q=Databases%20and%20SQL');
  expect(list.ok()).toBeTruthy();const item=(await list.json()).items[0];
  const note='Synthetic reviewer case '+Date.now();
  expect((await page.request.post('/api/user/learning/reports',{data:{itemId:item.id,reason:'link',note}})).ok()).toBeTruthy();
  const login=await page.request.post('/api/admin/auth/login',{data:{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}});
  expect(login.ok()).toBeTruthy();await page.goto('/admin/learning');
  const form=page.locator('form').filter({hasText:note});
  await form.getByLabel('Reason',{exact:true}).fill('Reviewed synthetic link report');
  await form.getByRole('checkbox').check();await form.getByRole('button',{name:'Apply review'}).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('region',{name:'Discovery coverage report'})).toBeVisible();
});

test('multi-discipline directory filtering, non-IT course details, and zero horizontal overflow',async({page})=>{
  await page.goto('/dashboard/courses');
  const discNav=page.getByRole('navigation',{name:'Browse by discipline'});
  await expect(discNav).toBeVisible();
  await discNav.getByRole('link',{name:/Business and Commerce/}).click();
  await expect(page).toHaveURL(/discipline=business/);
  await expect(page.getByRole('status').filter({hasText:/results?/}).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();

  const firstCourse=page.locator('article h2 a').first();
  await firstCourse.click();
  await expect(page.getByText('Discipline',{exact:true})).toBeVisible();
  await expect(page.getByText('Certification type',{exact:true})).toBeVisible();
  await expect(page.getByText('Last verification date',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});
