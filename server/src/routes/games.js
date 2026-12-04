const express=require('express');
const GamePlay=require('../models/GamePlay');
const requireAuth=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
const allowed=new Set(['bubble-pop','water-ripple','breathing-bubble','color-sorting','memory-match','puzzle-challenge','connecting-dots']);
router.get('/',async(req,res,next)=>{try{const doc=await GamePlay.findOne({user:req.user._id}).select('sessions').lean();res.json({sessions:(doc?.sessions||[]).slice(-200).reverse()});}catch(e){next(e);}});
router.get('/progress',async(req,res,next)=>{try{const doc=await GamePlay.findOne({user:req.user._id}).select('progress sessions').lean();res.json({progress:doc?.progress||{},sessions:(doc?.sessions||[]).slice(-250).reverse()});}catch(e){next(e);}});
router.put('/progress',async(req,res,next)=>{try{
 const progress=req.body?.progress;
 if(!progress||typeof progress!=='object'||Array.isArray(progress)||JSON.stringify(progress).length>30000)return res.status(400).json({message:'Please provide valid game progress.'});
 const clean={};
 for(const id of allowed){const game=progress[id];if(!game||typeof game!=='object')continue;clean[id]={};for(const mode of ['easy','medium','hard']){const value=game[mode]||{};const unlocked=Math.max(1,Math.min(10,Math.floor(Number(value.unlocked)||1)));const best=Math.max(0,Math.min(100000,Number(value.best)||0));const completed=Array.isArray(value.completed)?[...new Set(value.completed.map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=10))].slice(0,10):[];clean[id][mode]={unlocked,best,completed};}}
 const updates={progress:clean};
 if(Array.isArray(req.body.sessions)){
  const safe=req.body.sessions.slice(0,250).filter(s=>s&&allowed.has(s.gameId)&&typeof s.gameName==='string'&&Number.isInteger(Number(s.durationSeconds))&&Number(s.durationSeconds)>=0&&Number(s.durationSeconds)<=86400&&typeof s.completed==='boolean').map(s=>({gameId:s.gameId,gameName:s.gameName.slice(0,80),mode:['easy','medium','hard'].includes(s.mode)?s.mode:'easy',level:Math.max(1,Math.min(10,Math.floor(Number(s.level)||1))),durationSeconds:Number(s.durationSeconds),score:Number.isFinite(Number(s.score))?Math.max(0,Math.min(100000,Number(s.score))):null,completed:s.completed,playedAt:s.playedAt&&Number.isFinite(Date.parse(s.playedAt))?new Date(s.playedAt):new Date()}));
  updates.sessions=safe;
 }
 const doc=await GamePlay.findOneAndUpdate({user:req.user._id},{$set:updates},{new:true,upsert:true,setDefaultsOnInsert:true}).select('progress');
 res.json({progress:doc.progress});
}catch(e){next(e);}});
router.post('/session',async(req,res,next)=>{try{
 const {gameId,gameName,durationSeconds,score,completed}=req.body;
 const duration=Number(durationSeconds);
 if(!allowed.has(gameId)||typeof gameName!=='string'||gameName.length>80||!Number.isInteger(duration)||duration<0||duration>86400||!(score===null||score===undefined||(Number.isFinite(Number(score))&&Number(score)>=0&&Number(score)<=100000))||typeof completed!=='boolean')return res.status(400).json({message:'Please provide valid game session details.'});
 const session={gameId,gameName:gameName.trim(),durationSeconds:duration,score:score==null?null:Number(score),completed,playedAt:new Date()};
 const doc=await GamePlay.findOneAndUpdate({user:req.user._id},{$push:{sessions:{$each:[session],$position:0,$slice:200}}},{new:true,upsert:true,setDefaultsOnInsert:true}).select('sessions');
 res.status(201).json({session:doc.sessions[0]});
}catch(e){next(e);}});
router.delete('/session/:id',async(req,res,next)=>{try{const doc=await GamePlay.findOne({user:req.user._id});if(!doc)return res.status(404).json({message:'Session not found.'});const n=doc.sessions.length;doc.sessions=doc.sessions.filter(s=>String(s._id)!==req.params.id);if(n===doc.sessions.length)return res.status(404).json({message:'Session not found.'});await doc.save();res.status(204).end();}catch(e){next(e);}});
module.exports=router;
