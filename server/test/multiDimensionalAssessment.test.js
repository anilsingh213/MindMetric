'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeAssessment,buildSummary,scorePss4,scorePss10}=require('../src/services/multiDimensionalAssessment');

test('PSS-4 preserves reverse scoring for items two and three',()=>{
 assert.equal(scorePss4([0,0,0,0]),8);
 assert.equal(scorePss4([4,4,4,4]),8);
 assert.equal(scorePss4([4,0,0,4]),16);
});
test('PSS-10 reverses the standard four positively worded items',()=>{
 assert.equal(scorePss10(Array(10).fill(0)),16);
 assert.equal(scorePss10(Array(10).fill(4)),24);
 assert.throws(()=>scorePss10([0,1]),/ten responses/);
});
test('PSS-10 cannot be activated before permission is confirmed',()=>{assert.throws(()=>normalizeAssessment({psychological:{instrument:'PSS-10',answers:Array(10).fill(2)}}),/permission is confirmed/);});
test('normalization keeps dimensions separate and leaves missing answers null',()=>{
 const result=normalizeAssessment({emotional:{items:[{emotion:'anxious',intensity:7,frequency:'often'}]},sleepLifestyle:{sleepHours:5.5},triggers:{selected:['academic-pressure']}});
 assert.deepEqual(result.availableDimensions,['emotional','sleepLifestyle','triggers']);
 assert.equal(result.psychological.score,null);
 assert.equal(result.sleepLifestyle.sleepQuality,null);
 assert.equal(result.emotional.items[0].intensity,7);
});
test('fractional sleep duration is preserved',()=>{assert.equal(normalizeAssessment({sleepLifestyle:{sleepHours:7.5}}).sleepLifestyle.sleepHours,7.5);});
test('normalization validates ranges, enum values and duplicate trigger submissions',()=>{
 assert.throws(()=>normalizeAssessment({emotional:{items:[{emotion:'anxious',intensity:11,frequency:'often'}]}}),/intensity/);
 assert.throws(()=>normalizeAssessment({triggers:{selected:['workload','workload']}}),/Invalid stress trigger/);
 assert.throws(()=>normalizeAssessment({sleepLifestyle:{sleepDifficulty:'random'}}),/sleep follow-up/);
});
test('summary reports completeness and evidence-linked suggestions without a combined stress score',()=>{
 const data=normalizeAssessment({sleepLifestyle:{sleepHours:5},triggers:{selected:['academic-pressure']}});
 const summary=buildSummary(data);
 assert.equal(summary.availableDimensions.length,2);
 assert.equal(summary.psychological,null);
 assert.ok(summary.personalizedSuggestions.some(x=>x.topic==='Rest'));
 assert.ok(summary.personalizedSuggestions.some(x=>x.topic==='Pressure'));
 assert.match(summary.indicatorNotice,/not combined into a validated overall stress score/);
});
