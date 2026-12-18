import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { decimalToFils, filsToDecimalString } from "../../common/utils/money";
import { money } from "../../common/utils/serialize";

/** Restaurant local day boundaries. Asia/Amman is UTC+3 year-round since 2022. Configurable via env. */
const TZ_OFFSET_HOURS = Number(process.env.RESTAURANT_TZ_OFFSET_HOURS ?? 3);

export function startOfLocalDay(d: Date): Date {
  const shifted = new Date(d.getTime() + TZ_OFFSET_HOURS * 3600_000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - TZ_OFFSET_HOURS * 3600_000);
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every figure comes from a database aggregate or a query over real order rows. Nothing is mocked. */
  async overview() {
    const now = new Date();
    const todayStart = startOfLocalDay(now);
    const chartStart = new Date(todayStart.getTime() - 13 * 24 * 3600_000);

    const [
      totalOrders,
      todayOrders,
      pendingOrders,
      completedOrders,
      revenueAgg,
      todayRevenueAgg,
      totalProducts,
      activeProducts,
      statusGroups,
      recent,
      chartRows,
      topItems,
    ] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.count({ where: { createdAt: { gte: todayStart } } }),
      this.prisma.order.count({
        where: { status: { in: ["PENDING", "CONFIRMED"] } },
      }),
      this.prisma.order.count({ where: { status: "DELIVERED" } }),
      this.prisma.order.aggregate({
        _sum: { total: true },
        where: { status: "DELIVERED" },
      }),
      this.prisma.order.aggregate({
        _sum: { total: true },
        where: { status: "DELIVERED", createdAt: { gte: todayStart } },
      }),
      this.prisma.product.count(),
      this.prisma.product.count({ where: { isActive: true } }),
      this.prisma.order.groupBy({
        by: ["status"],
        _count: { _all: true },
        orderBy: { status: "asc" },
      }),
      this.prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          total: true,
          customerName: true,
          orderType: true,
          createdAt: true,
        },
      }),
      this.prisma.order.findMany({
        where: { createdAt: { gte: chartStart }, status: { not: "CANCELLED" } },
        select: { createdAt: true, total: true },
      }),
      this.prisma.orderItem.groupBy({
        by: ["productNameEn"],
        _sum: { quantity: true },
        _count: { _all: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 5,
        where: { order: { status: { not: "CANCELLED" } } },
      }),
    ]);

    // Money is summed in integer fils, so daily totals carry no floating-point rounding.
    const filsByDay = new Map<string, number>();
    for (let i = 0; i < 14; i++) {
      const d = new Date(
        chartStart.getTime() + i * 24 * 3600_000 + TZ_OFFSET_HOURS * 3600_000,
      );
      filsByDay.set(d.toISOString().slice(0, 10), 0);
    }
    for (const r of chartRows) {
      const key = new Date(r.createdAt.getTime() + TZ_OFFSET_HOURS * 3600_000)
        .toISOString()
        .slice(0, 10);
      filsByDay.set(key, (filsByDay.get(key) ?? 0) + decimalToFils(r.total));
    }

    return {
      totals: {
        orders: totalOrders,
        ordersToday: todayOrders,
        pendingOrders,
        completedOrders,
        revenue: money(revenueAgg._sum.total) ?? "0.000",
        revenueToday: money(todayRevenueAgg._sum.total) ?? "0.000",
        products: totalProducts,
        activeProducts,
      },
      statusStats: statusGroups.map((g) => ({
        status: g.status,
        count: g._count._all,
      })),
      bestSellers: topItems.map((t) => ({
        name: t.productNameEn,
        quantity: t._sum.quantity ?? 0,
        orders: t._count._all,
      })),
      salesChart: [...filsByDay.entries()].map(([date, fils]) => ({
        date,
        total: filsToDecimalString(fils),
      })),
      recentOrders: recent.map((o) => ({
        ...o,
        total: money(o.total) ?? "0.000",
      })),
    };
  }
}
