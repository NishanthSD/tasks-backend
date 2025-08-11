const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bodyParser = require('body-parser');

const app = express();
app.use(bodyParser.json());

// Replace with your MongoDB Atlas connection string
const uri = "mongodb+srv://nishanthsithadhandapani:07121917@cluster0.3hush.mongodb.net/";

const client = new MongoClient(uri);

let db, tasksCollection, commentsCollection;

async function connectDB() {
  await client.connect();
  db = client.db('task_manager_db');
  tasksCollection = db.collection('tasks');
  commentsCollection = db.collection('comments');
  console.log("Connected to MongoDB");
}

// --- TASKS ---

// Create a task
app.post('/tasks', async (req, res) => {
  try {
    const {
      title,
      description = '',
      status = 'pending', // pending, in-progress, done
      priority = 'medium', // low, medium, high
      dueDate = null,
      tags = [],
      subtasks = [], // [{title, status}]
    } = req.body;

    if (!title) return res.status(400).json({ message: "Title is required" });

    const task = {
      title,
      description,
      status,
      priority,
      tags,
      subtasks: subtasks.map(st => ({
        _id: new ObjectId(),
        title: st.title,
        status: st.status || 'pending'
      })),
      createdAt: new Date(),
      dueDate: dueDate ? new Date(dueDate) : null,
      completedAt: null,
    };

    const result = await tasksCollection.insertOne(task);
    res.status(201).json({ message: "Task created", taskId: result.insertedId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get list of tasks with optional filters & sorting
app.get('/tasks', async (req, res) => {
  try {
    const filter = {};
    const { status, priority, tags, sortBy = 'createdAt', order = 'desc' } = req.query;

    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (tags) filter.tags = { $all: tags.split(',') };

    const sortOrder = order === 'asc' ? 1 : -1;

    const tasks = await tasksCollection.find(filter)
      .sort({ [sortBy]: sortOrder })
      .toArray();

    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get task by ID (with comments)
app.get('/tasks/:id', async (req, res) => {
  try {
    const taskId = req.params.id;
    if (!ObjectId.isValid(taskId)) return res.status(400).json({ message: "Invalid task ID" });

    const task = await tasksCollection.findOne({ _id: new ObjectId(taskId) });
    if (!task) return res.status(404).json({ message: "Task not found" });

    const comments = await commentsCollection.find({ taskId: task._id }).sort({ createdAt: 1 }).toArray();

    res.json({ ...task, comments });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update task by ID
app.put('/tasks/:id', async (req, res) => {
  try {
    const taskId = req.params.id;
    if (!ObjectId.isValid(taskId)) return res.status(400).json({ message: "Invalid task ID" });

    const updates = { ...req.body, updatedAt: new Date() };
    if (updates.dueDate) updates.dueDate = new Date(updates.dueDate);

    if (updates.status === 'done') {
      updates.completedAt = new Date();
    } else if (updates.status && updates.status !== 'done') {
      updates.completedAt = null;
    }

    const result = await tasksCollection.updateOne(
      { _id: new ObjectId(taskId) },
      { $set: updates }
    );

    if (result.matchedCount === 0) return res.status(404).json({ message: "Task not found" });

    res.json({ message: "Task updated" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete task by ID (also deletes comments)
app.delete('/tasks/:id', async (req, res) => {
  try {
    const taskId = req.params.id;
    if (!ObjectId.isValid(taskId)) return res.status(400).json({ message: "Invalid task ID" });

    const result = await tasksCollection.deleteOne({ _id: new ObjectId(taskId) });
    if (result.deletedCount === 0) return res.status(404).json({ message: "Task not found" });

    await commentsCollection.deleteMany({ taskId: new ObjectId(taskId) });

    res.json({ message: "Task and related comments deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- COMMENTS ---

// Add comment to task
app.post('/tasks/:id/comments', async (req, res) => {
  try {
    const taskId = req.params.id;
    const { text } = req.body;

    if (!ObjectId.isValid(taskId)) return res.status(400).json({ message: "Invalid task ID" });
    if (!text) return res.status(400).json({ message: "Comment text required" });

    const comment = {
      taskId: new ObjectId(taskId),
      text,
      createdAt: new Date(),
    };

    const result = await commentsCollection.insertOne(comment);
    res.status(201).json({ message: "Comment added", commentId: result.insertedId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete comment by ID
app.delete('/comments/:id', async (req, res) => {
  try {
    const commentId = req.params.id;
    if (!ObjectId.isValid(commentId)) return res.status(400).json({ message: "Invalid comment ID" });

    const result = await commentsCollection.deleteOne({ _id: new ObjectId(commentId) });
    if (result.deletedCount === 0) return res.status(404).json({ message: "Comment not found" });

    res.json({ message: "Comment deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

connectDB().then(() => {
  app.listen(3000, () => {
    console.log("Task Manager API running on http://localhost:3000");
  });
});
