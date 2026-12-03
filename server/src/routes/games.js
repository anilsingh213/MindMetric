const express=require('express');
const GamePlay=require('../models/GamePlay');
const requireAuth=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
const allowed=new Set(['bubble-pop','water-ripple','breathing-bubble','color-sorting','memory-match','puzzle-challenge','connecting-dots']);
router.get('/',async(req,res,next)=>{try{const doc=await GamePlay.findOne({user:req.user._id}).select('sessions').lean();res.json({sessions:(doc?.sessions||[]).slice(-200).reverse()});}catch(e){next(e);}});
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
