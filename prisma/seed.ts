/**
 * Seed script: 5 demo users, follows, posts, one group chat, sample messages.
 * Run with: npx prisma db seed  (or npm run db:seed)
 * Guarded: never runs in production.
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

if (process.env.NODE_ENV === "production") {
  console.error("Seed disabled in production.");
  process.exit(0);
}

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database…");

  const passwordHash = await bcrypt.hash("password123", 12);

  // ── Users ──────────────────────────────────────────────────────────────────
  const [ali, sara, ahmed, fatima, bilal] = await Promise.all([
    upsertUser({
      username: "ali",
      name: "Ali Raza",
      email: "ali@example.com",
      passwordHash,
      bio: "Software engineer. Building things.",
      avatarUrl: "https://picsum.photos/seed/ali/200/200",
    }),
    upsertUser({
      username: "sara",
      name: "Sara Khan",
      email: "sara@example.com",
      passwordHash,
      bio: "Designer. Coffee addict.",
      avatarUrl: "https://picsum.photos/seed/sara/200/200",
    }),
    upsertUser({
      username: "ahmed",
      name: "Ahmed Malik",
      email: "ahmed@example.com",
      passwordHash,
      bio: "Full-stack dev. Open source enthusiast.",
      avatarUrl: "https://picsum.photos/seed/ahmed/200/200",
    }),
    upsertUser({
      username: "fatima",
      name: "Fatima Zahra",
      email: "fatima@example.com",
      passwordHash,
      bio: "Product manager. Making ideas happen.",
      avatarUrl: "https://picsum.photos/seed/fatima/200/200",
    }),
    upsertUser({
      username: "bilal",
      name: "Bilal Ahmed",
      email: "bilal@example.com",
      passwordHash,
      bio: "DevOps @ night. Dad by day.",
      avatarUrl: "https://picsum.photos/seed/bilal/200/200",
    }),
  ]);

  const users = [ali, sara, ahmed, fatima, bilal];
  console.log(`  ✓ ${users.length} users`);

  // ── Follows: ali ↔ sara, ali → ahmed, sara ↔ fatima, ahmed → bilal ─────────
  const follows = [
    { followerId: ali.id, followingId: sara.id },
    { followerId: sara.id, followingId: ali.id },
    { followerId: ali.id, followingId: ahmed.id },
    { followerId: ahmed.id, followingId: ali.id },
    { followerId: sara.id, followingId: fatima.id },
    { followerId: fatima.id, followingId: sara.id },
    { followerId: ahmed.id, followingId: bilal.id },
    { followerId: fatima.id, followingId: ali.id },
  ];

  for (const f of follows) {
    await prisma.follow
      .upsert({
        where: {
          followerId_followingId: f,
        },
        update: {},
        create: f,
      })
      .catch(() => {/* already exists */});
  }
  console.log(`  ✓ ${follows.length} follows`);

  // ── Posts ──────────────────────────────────────────────────────────────────
  const postsData = [
    { authorId: ali.id, caption: "Beautiful morning! ☀️ #morning #vibes", imageId: "10" },
    { authorId: ali.id, caption: "Working on something exciting. #coding", imageId: "20" },
    { authorId: sara.id, caption: "New design system dropped 🎨 #design #ui", imageId: "30" },
    { authorId: sara.id, caption: "Weekend mood 😎", imageId: "40" },
    { authorId: ahmed.id, caption: "Open source contributions FTW #opensource", imageId: "50" },
    { authorId: ahmed.id, caption: "Docker containers everywhere 🐳", imageId: "60" },
    { authorId: fatima.id, caption: "Product roadmap locked in ✅ #productmanagement", imageId: "70" },
    { authorId: fatima.id, caption: "Coffee and wireframes 🤌", imageId: "80" },
    { authorId: bilal.id, caption: "Infrastructure as code is beautiful", imageId: "90" },
    { authorId: bilal.id, caption: "Weekend with the kids 👨‍👧‍👦", imageId: "100" },
  ];

  const posts = [];
  for (const p of postsData) {
    const post = await prisma.post.create({
      data: {
        authorId: p.authorId,
        caption: p.caption,
        media: {
          create: {
            url: `https://picsum.photos/seed/${p.imageId}/1080/1080`,
            type: "IMAGE",
            width: 1080,
            height: 1080,
            position: 0,
          },
        },
      },
    });
    posts.push(post);
  }
  console.log(`  ✓ ${posts.length} posts`);

  // ── Likes: ali likes sara's posts, etc ────────────────────────────────────
  const likes = [
    { postId: posts[2].id, userId: ali.id },
    { postId: posts[3].id, userId: ali.id },
    { postId: posts[0].id, userId: sara.id },
    { postId: posts[4].id, userId: sara.id },
    { postId: posts[6].id, userId: ahmed.id },
  ];
  for (const l of likes) {
    await prisma.postLike.upsert({
      where: { postId_userId: l },
      update: {},
      create: l,
    });
  }

  // ── 1-to-1 Conversation: ali ↔ sara ───────────────────────────────────────
  const dm = await prisma.conversation.create({
    data: {
      isGroup: false,
      participants: {
        create: [
          { userId: ali.id, role: "MEMBER" },
          { userId: sara.id, role: "MEMBER" },
        ],
      },
    },
  });

  const dmMessages = [
    { senderId: ali.id, body: "Hey Sara! How are you?" },
    { senderId: sara.id, body: "Hey Ali! I'm great, working on the new design. You?" },
    { senderId: ali.id, body: "Same, been heads-down on a new feature 🚀" },
    { senderId: sara.id, body: "Nice! Share it when it's ready 👀" },
  ];
  let lastDmMsg = null;
  for (const m of dmMessages) {
    lastDmMsg = await prisma.message.create({
      data: {
        conversationId: dm.id,
        senderId: m.senderId,
        body: m.body,
        type: "TEXT",
        clientTempId: `seed-dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    });
  }
  if (lastDmMsg) {
    await prisma.conversation.update({
      where: { id: dm.id },
      data: { lastMessageAt: (lastDmMsg as { createdAt: Date }).createdAt },
    });
  }

  // ── Group Conversation ─────────────────────────────────────────────────────
  const group = await prisma.conversation.create({
    data: {
      isGroup: true,
      name: "Dev Squad 🚀",
      createdById: ali.id,
      participants: {
        create: [
          { userId: ali.id, role: "ADMIN" },
          { userId: sara.id, role: "MEMBER" },
          { userId: ahmed.id, role: "MEMBER" },
          { userId: fatima.id, role: "MEMBER" },
          { userId: bilal.id, role: "MEMBER" },
        ],
      },
    },
  });

  const groupMessages = [
    { senderId: ali.id, body: "Hey team! 👋 Welcome to Dev Squad" },
    { senderId: sara.id, body: "Hey everyone! 🎉" },
    { senderId: ahmed.id, body: "Let's build something amazing 💪" },
    { senderId: fatima.id, body: "Product and design are ready, go devs go!" },
    { senderId: bilal.id, body: "Infrastructure is solid, deploy when ready 🐳" },
  ];
  let lastGroupMsg = null;
  for (const m of groupMessages) {
    lastGroupMsg = await prisma.message.create({
      data: {
        conversationId: group.id,
        senderId: m.senderId,
        body: m.body,
        type: "TEXT",
        clientTempId: `seed-group-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    });
  }
  if (lastGroupMsg) {
    await prisma.conversation.update({
      where: { id: group.id },
      data: { lastMessageAt: (lastGroupMsg as { createdAt: Date }).createdAt },
    });
  }

  console.log(`  ✓ 1 DM + 1 group conversation with messages`);
  console.log("✅ Seed complete!");
  console.log("\nDemo accounts (password: password123):");
  for (const u of users) {
    console.log(`  @${u.username} — ${u.email}`);
  }
}

async function upsertUser(data: {
  username: string;
  name: string;
  email: string;
  passwordHash: string;
  bio?: string;
  avatarUrl?: string;
}) {
  return prisma.user.upsert({
    where: { username: data.username },
    update: {},
    create: data,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
