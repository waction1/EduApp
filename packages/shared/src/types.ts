export type Role = "admin" | "teacher" | "student";
export type Vec3 = [number, number, number];
export type Status = "draft" | "published";

export interface User { id: string; username: string; display_name: string; role: Role; teacher_request?: string | null }
export interface CourseSummary {
  id: string; title: string; description: string; status: Status; owner: boolean; invite_code?: string; progress?: number;
}
export interface TopicRef { id: string; title: string; status: Status; done: boolean; has_video: boolean; has_scene: boolean; item_count: number }
export interface Chapter { id: string; title: string; status: Status; topics: TopicRef[] }
export interface Course extends CourseSummary { chapters: Chapter[] }
export interface Topic {
  id: string; course_id: string; course_title: string; title: string; status: Status; owner: boolean;
  done: boolean;
  /** The ordered content of the section; quizzes are listed separately and always come last. */
  items: SectionItem[];
}
export type ItemKind = "lesson" | "assignment" | "lab";
export interface SectionItem {
  id: string; kind: ItemKind; title: string; body: string; font: string;
  video_job_id: string | null; scene: SceneDoc | null; scene_video_job_id: string | null;
  assignment: { id: string; title: string; body: string; due_at: string | null; max_score: number } | null;
}
export type JobKind = "manim" | "scene_compile" | "scene_video";
export type JobStatus = "queued" | "rendering" | "succeeded" | "failed";
export interface Job {
  id: string; topic_id: string; kind: JobKind; quality: "preview" | "final"; status: JobStatus; error: string;
  code: string; scene: SceneDoc | null; has_output: boolean; created_at: string;
}
export interface CodeTemplate { id: string; title: string; code: string }

export type SceneTemplate =
  | "projectile" | "pendulum" | "spring" | "incline" | "collision" | "custom"
  | "molecule" | "molecule_builder" | "atom" | "reaction";
export interface Param { id: string; label: string; unit: string; min: number; max: number; step: number; value: number }
export interface SceneObject {
  id: string; shape: "sphere" | "box" | "cylinder"; position: [string, string, string]; size: number;
  color: string; label: string; draggable: boolean;
}
export interface SceneDoc {
  version: 1;
  template: SceneTemplate;
  title: string;
  description: string;
  duration: number;
  params: Param[];
  objects: SceneObject[];
  goal: { text: string; metric: string; target: number; tolerance: number } | null;
  chemistry: { molecule?: string | null; elements?: string[] | null; element?: string | null; reaction?: string | null };
  interactions: { rotate: boolean; zoom: boolean; drag: boolean; vectors: boolean; graph: boolean };
  video: {
    duration: number;
    fps: 24 | 30;
    camera: { t: number; position: Vec3; target: Vec3 }[];
    params: { t: number; id: string; value: number }[];
    labels: { t: number; end: number; text: string; position: Vec3 }[];
    subtitles: { t: number; end: number; text: string }[];
  };
}
export interface TodoItem {
  kind: "resume" | "revision" | "assignment" | "quiz" | "grade_assignment" | "grade_quiz";
  title: string; course: string; link: string; due_at?: string | null; count?: number;
}
export interface Dashboard {
  stats: { courses: number; students?: number; progress?: number; todo: number; unread: number };
  todo: TodoItem[];
}
export interface GradeCell { status: "submitted" | "graded" | "revision"; score: number | null }
export interface Gradebook {
  course: string;
  columns: { id: string; kind: "assignment" | "quiz"; title: string; max: number }[];
  rows: { id: string; student: string; progress: number; cells: (GradeCell | null)[] }[];
}
