'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAnalytics, moodSignal, pearson } = require('../src/services/analytics');
const now = new Date('2026-12-05T12:00:00.000Z');
const row = (daysAgo, extra={}) => ({createdAt:new Date(now.getTime()-daysAgo*86400000),mood:'good',weightedStressIndex:35,reflectionScore:40,sleepHours:7.5,sleepQuality:4,mainStressor:'not-sure',moodTriggers:[],...extra});

test('mood labels map to an ordered reflection signal',()=>{
 assert.ok(moodSignal({mood:'great'})<moodSignal({mood:'rough'}));
 assert.equal(moodSignal({mood:'unmapped'}),null);
});
test('Pearson correlation requires three pairs and handles inverse pattern',()=>{
 assert.equal(pearson([[1,3],[2,2]]),null);
 assert.equal(pearson([[1,3],[2,2],[3,1]]),-1);
});
test('analytics compares periods, summarizes sleep and builds evidence-led plans',()=>{
 const records=[row(0,{mood:'rough',weightedStressIndex:82,sleepHours:5,mainStressor:'work-study'}),row(1,{mood:'low',weightedStressIndex:76,sleepHours:6,mainStressor:'work-study'}),row(2,{mood:'anxious',weightedStressIndex:70,sleepHours:5.5,mainStressor:'work-study'}),row(10,{mood:'good',weightedStressIndex:30,sleepHours:8}),row(11,{mood:'great',weightedStressIndex:25,sleepHours:8})];
 const result=buildAnalytics({assessments:records,rangeDays:7,now});
 assert.equal(result.totals.checkIns,3);
 assert.equal(result.averages.stress,76);
 assert.equal(result.sleep.underSevenHours,3);
 assert.equal(result.sleep.underSevenPercent,100);
 assert.equal(result.changes.stressPoints,48);
 assert.ok(result.personalizedPlan.some(item=>item.category==='sleep'));
 assert.ok(result.personalizedPlan.some(item=>item.category==='stress'));
 assert.ok(result.personalizedPlan.some(item=>item.category==='triggers'));
});
test('empty history returns clear no-data values and a gentle starter plan',()=>{
 const result=buildAnalytics({assessments:[],rangeDays:30,now});
 assert.equal(result.averages.stress,null);
 assert.equal(result.sleep.averageHours,null);
 assert.equal(result.totals.checkIns,0);
 assert.equal(result.personalizedPlan.length,1);
 assert.match(result.personalizedPlan[0].reason,/not enough recent check-ins/i);
});
