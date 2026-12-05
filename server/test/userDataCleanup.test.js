const test = require('node:test');
const assert = require('node:assert/strict');
const { deleteUserData } = require('../src/services/userDataCleanup');

function fakeModels(){
  const calls=[];
  const model= name=>({
    deleteMany: async query=>{calls.push({model:name,method:'deleteMany',query});return {deletedCount:1};},
    deleteOne: async query=>{calls.push({model:name,method:'deleteOne',query});return {deletedCount:1};},
    updateOne: async (query,update)=>{calls.push({model:name,method:'updateOne',query,update});return {modifiedCount:1};}
  });
  return {calls,models:{
    StressAssessment:model('StressAssessment'),
    JournalEntry:model('JournalEntry'),
    BehaviorEvent:model('BehaviorEvent'),
    GamePlay:model('GamePlay'),
    ProfileImage:model('ProfileImage'),
    RelaxationActivity:model('RelaxationActivity'),
    User:model('User')
  }};
}

test('wellness data deletion clears assessments, journals, activity, games and relaxation sessions while preserving favorites',async()=>{
  const {calls,models}=fakeModels();
  await deleteUserData('user-123',{models});
  assert.equal(calls.length,7);
  assert.ok(calls.some(x=>x.model==='StressAssessment'&&x.method==='deleteMany'));
  assert.ok(calls.some(x=>x.model==='JournalEntry'&&x.method==='deleteMany'));
  assert.ok(calls.some(x=>x.model==='BehaviorEvent'&&x.method==='deleteMany'));
  assert.ok(calls.some(x=>x.model==='GamePlay'&&x.method==='deleteMany'));
  assert.ok(calls.some(x=>x.model==='ProfileImage'&&x.method==='deleteMany'));
  assert.ok(calls.some(x=>x.model==='RelaxationActivity'&&x.method==='updateOne'&&x.update.$set.sessions.length===0));
  assert.equal(calls.some(x=>x.model==='User'),false);
});

test('account deletion removes all user-owned records and the user document',async()=>{
  const {calls,models}=fakeModels();
  await deleteUserData('user-456',{models,includeAccount:true});
  assert.equal(calls.length,6);
  assert.ok(calls.some(x=>x.model==='RelaxationActivity'&&x.method==='deleteMany'));
  assert.ok(calls.some(x=>x.model==='ProfileImage'&&x.method==='deleteMany'));
  assert.ok(calls.some(x=>x.model==='User'&&x.method==='deleteOne'&&x.query._id==='user-456'));
});
