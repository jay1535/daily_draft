import { prisma } from "@/lib/prisma";
import {
    publicWhere,
    type ArticleStatusName,
  } from "@/lib/logic";

export async function getFollowing(userId: string) {
    const follows = await prisma.follow.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  
    const ids = (kind: "CATEGORY" | "AUTHOR") =>
      follows
        .filter((follow) => follow.kind === kind)
        .map((follow) => follow.targetId);
  
    const [categories, authors] = await Promise.all([
      prisma.category.findMany({
        where: { id: { in: ids("CATEGORY") } },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
        },
      }),
  
      prisma.user.findMany({
        where: {
          id: { in: ids("AUTHOR") },
          banned: false,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          image: true,
          bio: true,
        },
      }),
    ]);
  
    return { categories, authors };
  }
  
  export async function getAttempts(userId: string) {
    return prisma.quizAttempt.findMany({
      where: { userId },
      include: {
        quiz: {
          include: {
            article: {
              select: {
                title: true,
                slug: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }
  
  export async function isBookmarked(
    userId: string,
    articleId: string,
  ) {
    const row = await prisma.bookmark.findUnique({
      where: {
        userId_articleId: {
          userId,
          articleId,
        },
      },
      select: {
        userId: true,
      },
    });
  
    return Boolean(row);
  }
  
  export async function getUsers() {
    return prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        banned: true,
        createdAt: true,
      },
    });
  }
  
  export async function getModerationQueue() {
    return prisma.article.findMany({
      include: {
        author: {
          select: {
            name: true,
          },
        },
        category: true,
      },
      orderBy: { updatedAt: "desc" },
    });
  }
  
  export async function getAnalytics() {
    const [
      users,
      articles,
      views,
      popular,
      byStatus,
      byRole,
      bookmarks,
      attempts,
    ] = await Promise.all([
      prisma.user.count(),
  
      prisma.article.count(),
  
      prisma.article.aggregate({
        _sum: {
          viewCount: true,
        },
      }),
  
      prisma.article.findMany({
        where: publicWhere(new Date()),
        orderBy: { viewCount: "desc" },
        take: 5,
        select: {
          id: true,
          title: true,
          slug: true,
          viewCount: true,
          category: {
            select: {
              name: true,
            },
          },
        },
      }),
  
      prisma.article.groupBy({
        by: ["status"],
        _count: {
          _all: true,
        },
      }),
  
      prisma.user.groupBy({
        by: ["role"],
        _count: {
          _all: true,
        },
      }),
  
      prisma.bookmark.count(),
  
      prisma.quizAttempt.count(),
    ]);
  
    const status = Object.fromEntries(
      byStatus.map((row) => [
        row.status,
        row._count._all,
      ]),
    ) as Partial<Record<ArticleStatusName, number>>;
  
    const roles = Object.fromEntries(
      byRole.map((row) => [
        row.role,
        row._count._all,
      ]),
    ) as Partial<Record<"USER" | "WRITER" | "ADMIN", number>>;
  
    return {
      users,
      articles,
      views: views._sum.viewCount ?? 0,
      popular,
      status,
      roles,
      bookmarks,
      attempts,
    };
  }
  