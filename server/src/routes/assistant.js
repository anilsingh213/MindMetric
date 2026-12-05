'use strict';
const express=require('express');
const rateLimit=require('express-rate-limit');
const requireAuth=require('../middleware/auth');
const StressAssessment=require('../models/StressAssessment');
const JournalEntry=require('../models/JournalEntry');
const {generateWellnessText,detectCrisis,crisisResponse}=require('../services/aiWellness');
const router=express.Router();
router.use(requireAuth);
router.use(rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false,message:{message:'MindMetric assistant is receiving many requests. Please wait a little and try again.'}}));
function consent(req,res){if(req.body?.aiConsent===true)return true;res.status(400).json({message:'Please review and accept the AI privacy notice before using this feature.'});return false;}
const sinceDays=days=>new Date(Date.now()-days*86400000);
async function loadCheckins(userId,days=7){return StressAssessment.find({user:userId,createdAt:{$gte:sinceDays(days)}}).sort({createdAt:-1}).limit(30).select('mood moodLabel reflectionScore weightedStressIndex sleepHours sleepQuality workloadLevel energyLevel tensionLevel mainStressor moodTriggers createdAt').lean();}
async function loadJournals(userId,days=14){return JournalEntry.find({user:userId,createdAt:{$gte:sinceDays(days)}}).sort({createdAt:-1}).limit(7).select('body prompt createdAt').lean();}
const compactCheckins=rows=>rows.map(x=>({date:x.createdAt,mood:x.moodLabel||x.mood,reflectionScore:x.reflectionScore,stressIndex:x.weightedStressIndex,sleepHours:x.sleepHours,stressor:x.mainStressor,triggers:(x.moodTriggers||[]).slice(0,5)}));
router.post('/chat',async(req,res,next)=>{
 try{
  if(!consent(req,res))return;
  const message=typeof req.body.message==='string'?req.body.message.trim():'';
  if(!message||message.length>1000)return res.status(400).json({message:'Message must contain 1 to 1,000 characters.'});
  if(detectCrisis(message))return res.json({reply:crisisResponse(),mode:'safety',disclaimer:'MindMetric is not an emergency service.'});
  let context={message};
  if(req.body.includeContext===true){const [checks,entries]=await Promise.all([loadCheckins(req.user._id,7),loadJournals(req.user._id,7)]);if(entries.some(x=>detectCrisis(x.body)))return res.json({reply:crisisResponse(),mode:'safety',disclaimer:'MindMetric is not an emergency service.'});context={...context,checkins:compactCheckins(checks),journalExcerpts:entries.slice(0,3).map(x=>({date:x.createdAt,text:x.body.slice(0,900)}))};}
  const result=await generateWellnessText('chat',context);
  res.json({reply:result.text,mode:result.mode,notice:result.notice||null,disclaimer:'General wellness support only; not a diagnosis, treatment, or emergency service.'});
 }catch(error){next(error);}
});
router.post('/journal-summary',async(req,res,next)=>{
 try{
  if(!consent(req,res))return;
  const entries=await loadJournals(req.user._id,14);
  if(entries.some(x=>detectCrisis(x.body)))return res.json({summary:crisisResponse(),entryCount:entries.length,periodDays:14,mode:'safety',disclaimer:'A journal reflection is not an emergency service.'});
  const result=await generateWellnessText('journal-summary',{entries:entries.map(x=>({date:x.createdAt,prompt:x.prompt,text:x.body.slice(0,1800)}))});
  res.json({summary:result.text,entryCount:entries.length,periodDays:14,mode:result.mode,notice:result.notice||null,disclaimer:'A reflective summary of your writing, not a psychological assessment or diagnosis.'});
 }catch(error){next(error);}
});
router.post('/weekly-reflection',async(req,res,next)=>{
 try{
  if(!consent(req,res))return;
  const [checks,entries]=await Promise.all([loadCheckins(req.user._id,7),loadJournals(req.user._id,7)]);
  if(entries.some(x=>detectCrisis(x.body)))return res.json({reflection:crisisResponse(),checkInCount:checks.length,journalEntryCount:entries.length,periodDays:7,mode:'safety',disclaimer:'A weekly reflection is not an emergency service.'});
  const triggers={};checks.forEach(x=>(x.moodTriggers||[]).forEach(t=>triggers[t]=(triggers[t]||0)+1));
  const topTriggers=Object.entries(triggers).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]);
  const result=await generateWellnessText('weekly-reflection',{checkins:compactCheckins(checks),journalEntries:entries.map(x=>({date:x.createdAt,text:x.body.slice(0,1000)})),topTriggers});
  res.json({reflection:result.text,checkInCount:checks.length,journalEntryCount:entries.length,periodDays:7,mode:result.mode,notice:result.notice||null,disclaimer:'Based only on your self-reported MindMetric records. Not a clinical assessment.'});
 }catch(error){next(error);}
});
router.post('/recommendations',async(req,res,next)=>{
 try{
  if(!consent(req,res))return;
  const checks=await loadCheckins(req.user._id,14);
  const triggers={};checks.forEach(x=>(x.moodTriggers||[]).forEach(t=>triggers[t]=(triggers[t]||0)+1));
  const topTriggers=Object.entries(triggers).sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0]);
  const result=await generateWellnessText('recommendations',{checkins:compactCheckins(checks),topTriggers});
  res.json({recommendations:result.text,checkInCount:checks.length,mode:result.mode,notice:result.notice||null,disclaimer:'Suggestions are optional general-wellness ideas, not medical advice.'});
 }catch(error){next(error);}
});
module.exports=router;
