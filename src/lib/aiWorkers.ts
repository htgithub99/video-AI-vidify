import { chatRoomLanes } from "./chatExecutionPolicy.js";
import { MOTION_STORY_CONFIG } from "../constants/studioConfig.js";
import { type MotionAiExecution } from "../types/studio.js";

export const motionSceneWorkerIds = (exec?: Pick<MotionAiExecution, "multiSceneRooms">): string[] => MOTION_STORY_CONFIG.SCENE_WORKER_IDS.slice(0, chatRoomLanes({ multiRoom: exec?.multiSceneRooms === true }));

export const motionContentWorkerIds = (exec?: Pick<MotionAiExecution, "multiRoom">): string[] => MOTION_STORY_CONFIG.WORKER_IDS.slice(0, exec?.multiRoom === true ? MOTION_STORY_CONFIG.WORKER_IDS.length : chatRoomLanes(exec));

export const motionPlanWorkerIds = (exec?: Pick<MotionAiExecution, "multiRoom">): string[] => MOTION_STORY_CONFIG.PLAN_WORKER_IDS.slice(0, chatRoomLanes(exec));

export const motionLightWorkerIds = (exec?: Pick<MotionAiExecution, "multiRoom">): string[] => MOTION_STORY_CONFIG.LIGHT_WORKER_IDS.slice(0, chatRoomLanes(exec));
