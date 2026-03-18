import { ObjectId } from 'mongodb';
import { getDb } from './mongodb';

export type TaskStatus = 'notStarted' | 'inProgress' | 'completed';

export interface Task {
  id: string;
  ownerEmail: string;
  title: string;
  status: TaskStatus;
  dueDate?: string;
  assignedTo?: string;
  assignedEmail?: string;
  linkedEmailId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

type TaskDoc = {
  _id: ObjectId;
  ownerEmail: string;
  title: string;
  status: TaskStatus;
  dueDate?: Date;
  assignedTo?: string;
  assignedEmail?: string;
  linkedEmailId?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
};

function toTask(doc: TaskDoc): Task {
  return {
    id: doc._id.toString(),
    ownerEmail: doc.ownerEmail,
    title: doc.title,
    status: doc.status,
    dueDate: doc.dueDate ? doc.dueDate.toISOString() : undefined,
    assignedTo: doc.assignedTo,
    assignedEmail: doc.assignedEmail,
    linkedEmailId: doc.linkedEmailId,
    notes: doc.notes,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function parseOptionalDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export async function createTask(input: {
  ownerEmail: string;
  title: string;
  assignedTo?: string;
  assignedEmail?: string;
  dueDate?: string;
  linkedEmailId?: string;
  notes?: string;
}): Promise<{ success: boolean; task?: Task; error?: string }> {
  try {
    const db = await getDb();
    const now = new Date();

    const doc: Omit<TaskDoc, '_id'> = {
      ownerEmail: input.ownerEmail,
      title: input.title,
      status: 'notStarted',
      dueDate: parseOptionalDate(input.dueDate),
      assignedTo: input.assignedTo,
      assignedEmail: input.assignedEmail,
      linkedEmailId: input.linkedEmailId,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };

    const result = await db.collection<Omit<TaskDoc, '_id'>>('tasks').insertOne(doc);
    const created: TaskDoc = { _id: result.insertedId, ...(doc as any) };

    return { success: true, task: toTask(created) };
  } catch (err: any) {
    console.error('[Tasks] createTask error:', err.message);
    return { success: false, error: err.message };
  }
}

export async function getTasks(input: {
  ownerEmail: string;
  status?: TaskStatus;
  limit?: number;
}): Promise<{ success: boolean; tasks?: Task[]; error?: string }> {
  try {
    const db = await getDb();
    const limit = Math.max(1, Math.min(input.limit ?? 50, 200));

    const filter: Partial<Pick<TaskDoc, 'ownerEmail' | 'status'>> = {
      ownerEmail: input.ownerEmail,
    };
    if (input.status) filter.status = input.status;

    const docs = await db
      .collection<TaskDoc>('tasks')
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();

    return { success: true, tasks: docs.map(toTask) };
  } catch (err: any) {
    console.error('[Tasks] getTasks error:', err.message);
    return { success: false, error: err.message };
  }
}

export async function updateTaskStatus(input: {
  ownerEmail: string;
  taskId: string;
  status: TaskStatus;
}): Promise<{ success: boolean; task?: Task; error?: string }> {
  try {
    const db = await getDb();
    const _id = new ObjectId(input.taskId);
    const now = new Date();

    const result = await db.collection<TaskDoc>('tasks').findOneAndUpdate(
      { _id, ownerEmail: input.ownerEmail },
      { $set: { status: input.status, updatedAt: now } },
      { returnDocument: 'after' }
    );

    if (!result) {
      return { success: false, error: 'Task not found' };
    }

    return { success: true, task: toTask(result) };
  } catch (err: any) {
    console.error('[Tasks] updateTaskStatus error:', err.message);
    return { success: false, error: err.message };
  }
}