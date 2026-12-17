import { test, expect } from '@playwright/test';
test('teacher edits resources and prerequisites, handles cycle conflicts, and confirms deletion', async ({ page }) => {
  let topic={id:'2',classId:'8',topicName:'Trees',description:'',lectureUrl:null,notesUrl:null};let prerequisites=[];let conflict=false;const writes=[];
  await page.route('**/api/**',async route => {
    const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method();
    if(path.endsWith('/auth/teacher/login')) return route.fulfill({json:{accessToken:'test-token',tokenType:'Bearer',expiresIn:900}});
    if(path.endsWith('/auth/teacher/me')) return route.fulfill({json:{teacherId:'42',role:'TEACHER'}});
    if(path.endsWith('/classes/8/topics')) return route.fulfill({json:{items:[{id:'1',topicName:'Foundations'},...(topic?[topic]:[])],totalElements:topic?2:1,totalPages:1}});
    if(method==='PUT') { writes.push(request.postDataJSON());if(conflict) return route.fulfill({status:409,json:{}});topic={...topic,...request.postDataJSON()};prerequisites=topic.prerequisiteTopicIds.map(id=>({id:'5',prerequisiteTopicId:String(id),prerequisiteTopicName:'Foundations'}));return route.fulfill({json:{topic,prerequisites}}); }
    if(method==='DELETE') { topic=null;return route.fulfill({status:204}); }
    if(path.endsWith('/graph')) return route.fulfill({json:{targetTopicId:'2',nodes:[{id:'2',classId:'8',topicName:'Trees'}],edges:[],learningOrder:['2']}});
    if(path.endsWith('/topics/2')) return route.fulfill({json:{topic,prerequisites}});
    return route.fulfill({json:{items:[],totalPages:0,totalElements:0}});
  });
  await page.goto('/teacher/topics?classId=8');await page.getByLabel('Teacher ID',{exact:true}).fill('teacher');await page.getByLabel('Password',{exact:true}).fill('test-password');await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('button',{name:'Trees',exact:true}).click();await expect(page.getByLabel('Topic name',{exact:true})).toHaveValue('Trees');
  await page.getByLabel('Notes link').fill('https://example.com/notes');await page.getByLabel('Add prerequisite',{exact:true}).selectOption('1');
  conflict=true;await page.getByRole('button',{name:'Save topic',exact:true}).click();await expect(page.getByRole('alert')).toContainText('cycle');await expect(page.getByLabel('Topic name')).toHaveValue('Trees');
  conflict=false;await page.getByRole('button',{name:'Save topic',exact:true}).click();await expect(page.getByRole('status')).toContainText('saved');expect(writes.at(-1).prerequisiteTopicIds).toEqual([1]);
  await page.getByRole('button',{name:'Trees',exact:true}).click();await expect(page.getByRole('button',{name:'Remove prerequisite Foundations'})).toBeVisible();
  await page.getByRole('button',{name:'Delete topic',exact:true}).click();await page.getByRole('button',{name:'Cancel deletion'}).click();expect(topic).not.toBeNull();
  await page.getByRole('button',{name:'Delete topic',exact:true}).click();await page.getByRole('button',{name:'Confirm deletion'}).click();await expect(page.getByRole('status')).toContainText('deleted');expect(topic).toBeNull();
});
