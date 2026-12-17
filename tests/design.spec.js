import { test, expect } from '@playwright/test';
for (const [width,height] of [[1440,900],[768,1024],[390,844]]) {
  test(`Figma pages load local assets and fit ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width,height });
    const errors=[];page.on('pageerror',error => errors.push(error.message));
    await page.route('**/api/**',route => route.fulfill({ json:{ items:[],totalPages:0,totalElements:0 } }));
    for (const [path,name] of [['/','landing'],['/teacher/login','login'],['/student','selection'],['/student/subjects?semesterId=1','subjects']]) {
      await page.goto(path);await page.evaluate(() => document.fonts.ready);
      await expect(page.locator('main')).toBeVisible();
      await page.screenshot({ path:`/private/tmp/college-figma/${name}-${width}.png`,fullPage:true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),`${name} overflow`).toBe(true);
      expect(await page.locator('img').evaluateAll(images => images.filter(image => !image.complete || !image.naturalWidth).map(image => image.src))).toEqual([]);
      expect(await page.locator('img').evaluateAll(images => images.filter(image => { const box = image.getBoundingClientRect(); return !box.width || !box.height || Math.abs(image.offsetWidth - image.naturalWidth) > 1 || Math.abs(image.offsetHeight - image.naturalHeight) > 1; }).map(image => image.src))).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}
for (const [width,height] of [[1440,900],[768,1024],[390,844]]) {
  test(`populated curriculum and graph screens fit ${width}x${height}`, async ({ page }, testInfo) => {
    await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const topic={id:'5',classId:'4',topicName:'Trees & BST',description:'Binary trees and traversal',notesUrl:null,lectureUrl:null};
    await page.route('**/api/**',async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith('/auth/teacher/login')) return route.fulfill({json:{accessToken:'test-token',tokenType:'Bearer',expiresIn:900}});
      if(path.endsWith('/auth/teacher/me')) return route.fulfill({json:{teacherId:'42',role:'TEACHER'}});
      if(path.endsWith('/graph')) return route.fulfill({json:{targetTopicId:'5',nodes:[{id:'6',classId:'4',topicName:'Recursion'},topic],edges:[{id:'1',source:'6',target:'5'}],learningOrder:['6','5']}});
      if(path.endsWith('/topics/5')) return route.fulfill({json:{topic,prerequisites:[]}});
      const items=path.endsWith('/batches')?[{id:'1',batchName:'Computer Science 2026'}]:path.endsWith('/semesters')?[{id:'2',semesterNumber:1}]:path.endsWith('/subjects')?[{id:'3',subjectName:'Data Structures & Algorithms',subjectCode:'CS201'}]:path.endsWith('/classes')?[{id:'4',className:'Trees, Graphs and Recursion'}]:[topic];
      return route.fulfill({json:{items,totalPages:1,totalElements:items.length}});
    });
    async function capture(name) {
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:`/private/tmp/college-figma/${name}-${width}.png`,fullPage:true});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),name).toBe(true);
      expect(await page.locator('img').evaluateAll(images=>images.filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src))).toEqual([]);
    }
    for(const [route,name] of [['/student/subjects?semesterId=2','student-subjects'],['/student/classes?subjectId=3','student-classes'],['/student/topic/5/graph','student-graph']]) {
      await page.goto(route);await expect(page.getByRole('status')).toHaveCount(0);await capture(name);
    }
    await page.goto('/teacher/setup');await page.getByLabel('Teacher ID',{exact:true}).fill('teacher');await page.getByLabel('Password',{exact:true}).fill('test-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page.getByLabel('Academic Batch')).toBeVisible();await capture('teacher-selection');
    await page.getByLabel('Academic Batch').selectOption('1');await page.getByLabel('Semester',{exact:true}).selectOption('2');await page.getByRole('button',{name:/Proceed to Dependency Studio/}).click();
    await expect(page.getByRole('heading',{name:'Data Structures & Algorithms (CS201)',exact:true})).toBeVisible();await capture('teacher-subjects');
    await page.getByRole('navigation',{name:'Teacher navigation'}).getByRole('link',{name:'Classes',exact:true}).click();
    await page.getByLabel('Select batch').selectOption('1');await page.getByLabel('Select semester').selectOption('2');await page.getByLabel('Select subject').selectOption('3');await expect(page.getByRole('heading',{name:'Trees, Graphs and Recursion'})).toBeVisible();await capture('teacher-classes');
    await page.getByRole('link',{name:'Explore',exact:true}).click();await page.getByRole('button',{name:'Trees & BST',exact:true}).click();await expect(page.getByLabel('Topic name',{exact:true})).toHaveValue('Trees & BST');await expect(page.locator('.react-flow__edge-path')).toHaveCount(1);await capture('teacher-graph');
    expect(errors).toEqual([]);
  });
}
