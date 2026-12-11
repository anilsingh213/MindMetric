require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const checkInRoutes = require('./routes/checkins');
const journalRoutes = require('./routes/journal');
const habitRoutes = require('./routes/habits');
const insightRoutes = require('./routes/insights');
const profileRoutes = require('./routes/profile');
const relaxationRoutes = require('./routes/relaxation');
const behaviorRoutes = require('./routes/behavior');
const gameRoutes = require('./routes/games');
const dashboardRoutes = require('./routes/dashboard');
const settingsRoutes = require('./routes/settings');
const assistantRoutes = require('./routes/assistant');
const apiInfoRoutes = require('./routes/apiInfo');
const { csrfProtection } = require('./middleware/csrf');
const { requestContext, safeTokenMatch, metricsSnapshot } = require('./middleware/observability');

const app = express();
const port = process.env.PORT || 5000;
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5500').split(',').map(value => value.trim()).filter(Boolean);
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === 'false' ? false : 1);
app.use(requestContext);
app.use(helmet());
app.use(compression({ threshold: 1024 }));
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  }, credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', csrfProtection);

app.get('/api/health', (req, res) => res.json({status:'ok',service:'MindMetric API',timestamp:new Date().toISOString(),requestId:req.requestId}));
app.get('/api/health/live', (req, res) => res.status(200).json({status:'alive',service:'MindMetric API',uptimeSeconds:Math.floor(process.uptime()),requestId:req.requestId}));
app.get('/api/health/ready', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  return res.status(ready ? 200 : 503).json({status:ready?'ready':'not_ready',database:ready?'connected':'unavailable',requestId:req.requestId});
});
app.get('/api/metrics', rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:'draft-7',legacyHeaders:false}), (req, res) => {
  const expected = process.env.METRICS_TOKEN;
  const provided = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!safeTokenMatch(expected, provided)) return res.status(404).json({message:'Not found.'});
  return res.json(metricsSnapshot());
});
app.use('/api', rateLimit({windowMs:15*60*1000,limit:300,standardHeaders:'draft-7',legacyHeaders:false}));
app.use('/api/auth',authRoutes);
app.use('/api/checkins',checkInRoutes);
app.use('/api/assessments',checkInRoutes);
app.use('/api/mood',checkInRoutes);
app.use('/api/sleep',checkInRoutes);
app.use('/api/lifestyle',checkInRoutes);
app.use('/api/journal',journalRoutes);
app.use('/api/habits',habitRoutes);
app.use('/api/insights',insightRoutes);
app.use('/api/progress',insightRoutes);
app.use('/api/profile',profileRoutes);
app.use('/api/relaxation',relaxationRoutes);
app.use('/api/behavior',behaviorRoutes);
app.use('/api/games',gameRoutes);
app.use('/api/dashboard',dashboardRoutes);
app.use('/api/settings',settingsRoutes);
app.use('/api/assistant',assistantRoutes);
app.use('/api',apiInfoRoutes);
app.use((req,res)=>res.status(404).json({success:false,error:{code:'ROUTE_NOT_FOUND',message:'Route not found.'},message:'Route not found.',requestId:req.requestId}));
app.use((error,req,res,next)=>{
  if(res.headersSent)return next(error);
  const send=(status,code,message)=>res.status(status).json({success:false,error:{code,message},message,requestId:req.requestId});
  if(error.message==='Origin is not allowed by CORS.')return send(403,'ORIGIN_NOT_ALLOWED','This website is not allowed to access the API.');
  if(error.type==='entity.parse.failed')return send(400,'INVALID_JSON','Invalid JSON request body.');
  if(error.type==='entity.too.large')return send(413,'REQUEST_TOO_LARGE','Request body is too large.');
  if(error.name==='CastError')return send(400,'INVALID_RESOURCE_ID','Invalid resource identifier.');
  if(error.name==='ValidationError')return send(400,'VALIDATION_ERROR','Please check the submitted information.');
  if(error.code===11000)return send(409,'RESOURCE_CONFLICT','A record with this information already exists.');
  console.error(JSON.stringify({level:'error',event:'api.unhandled_error',requestId:req.requestId,method:req.method,errorName:error.name||'Error'}));
  return send(500,'INTERNAL_ERROR','Something went wrong. Please try again.');
});
let server;
async function start(){
  if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
  await connectDB();
  server=app.listen(port,()=>console.log(JSON.stringify({level:'info',event:'api.started',port,node:process.version})));
}
async function shutdown(signal){
  console.log(JSON.stringify({level:'info',event:'api.shutdown',signal}));
  if(server)await new Promise(resolve=>server.close(resolve));
  await mongoose.disconnect();
  process.exit(0);
}
if(require.main===module){
  process.once('SIGTERM',()=>shutdown('SIGTERM'));
  process.once('SIGINT',()=>shutdown('SIGINT'));
  start().catch(error=>{console.error(JSON.stringify({level:'fatal',event:'api.startup_failed',message:error.message}));process.exit(1);});
}
module.exports=app;
