import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
let server, api, topics;const calls=[];
before(async () => {
  globalThis.window={location:{origin:'http://localhost:5173'}};
  server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'});
  api=await server.ssrLoadModule('/src/services/api.js');topics=await server.ssrLoadModule('/src/features/teacher/management/topicApi.js');
  api.configureSession('test-token');api.teacherApi.defaults.adapter=async config => { calls.push(config);assert.equal(config.headers.Authorization,'Bearer test-token');return {config,status:200,headers:{},data:{}}; };
});
after(async () => { api.configureSession(null);await server.close();delete globalThis.window; });
test('topic create and update use exact API fields and preserve prerequisites',async () => {
  const values={topicName:' Trees ',description:'Foundations',notesUrl:'https://example.com/notes',prerequisiteTopicIds:['1','2','1']};
  await topics.topicApi.save(null,'3',values);await topics.topicApi.save('4','3',values);await topics.topicApi.detail('4');await topics.topicApi.remove('4');
  assert.deepEqual(calls.map(c=>[c.method,c.url]),[['post','/topics'],['put','/topics/4'],['get','/topics/4'],['delete','/topics/4']]);
  assert.deepEqual(JSON.parse(calls[0].data),{topicName:'Trees',description:'Foundations',notesUrl:'https://example.com/notes',lectureUrl:null,prerequisiteTopicIds:[1,2],classId:3});
  assert.equal(JSON.parse(calls[1].data).classId,undefined);
});
test('invalid URLs and unsafe prerequisite IDs cannot send writes',async () => {
  const before=calls.length;
  for(const values of [{topicName:''},{topicName:'X',lectureUrl:'javascript:alert(1)'},{topicName:'X',notesUrl:'https://user:password@example.com'},{topicName:'X',prerequisiteTopicIds:['9007199254740993']}]) await assert.rejects(topics.topicApi.save(null,'1',values));
  assert.equal(calls.length,before);assert.match(topics.topicError({response:{status:409}}),/cycle/);
});
