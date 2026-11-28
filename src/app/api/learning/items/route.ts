import { learningRequest } from '@/server/services/learning/http';
import { searchLearning } from '@/server/services/learning/recommendations';
export function GET(req:Request){return learningRequest(req,user=>searchLearning(user,new URL(req.url).searchParams));}
