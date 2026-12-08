import { describe, expect, it } from "vitest";
import { parseMysqlPlan, parsePostgresPlan } from "./explain.js";

describe("EXPLAIN plan parsers", () => {
  it("parses PostgreSQL JSON EXPLAIN plan and flags Seq Scan with filter", () => {
    const pgJson = [
      {
        Plan: {
          "Node Type": "Sort",
          "Total Cost": 22.5,
          "Plan Rows": 10,
          "Actual Rows": 2,
          "Actual Total Time": 0.123,
          Plans: [
            {
              "Node Type": "Seq Scan",
              "Relation Name": "ledger_orders",
              Filter: "(status = 'paid'::text)",
              "Total Cost": 15.0,
              "Plan Rows": 10,
              "Actual Rows": 2,
              "Actual Total Time": 0.05,
            },
          ],
        },
      },
    ];

    const res = parsePostgresPlan(pgJson);
    expect(res.nodes.length).toBe(2);
    expect(res.nodes[1]?.relation).toBe("ledger_orders");
    expect(res.insights.some((i) => i.severity === "warn")).toBe(true);
  });

  it("parses MySQL 8 JSON EXPLAIN plan and recognizes index range scan", () => {
    const mysqlJson = {
      query_block: {
        select_id: 1,
        table: {
          table_name: "ledger_orders",
          access_type: "range",
          key: "idx_status_created",
          rows_examined_per_scan: 4,
          attached_condition: "(ledger_orders.amount >= 500.00)",
          cost_info: { read_cost: "1.2", eval_cost: "0.4" },
        },
      },
    };

    const res = parseMysqlPlan(mysqlJson);
    expect(res.nodes.length).toBe(1);
    expect(res.nodes[0]?.indexName).toBe("idx_status_created");
    expect(res.insights.some((i) => i.severity === "good")).toBe(true);
  });
});
