from mcp.server.mcpserver import MCPServer
from analytics_tools import register_analytics_tools
from da2_stats_ml_tools import register_da2_stats_ml_tools
from da2_bi_pipeline_tools import register_da2_bi_pipeline_tools
from da3_prob_forecast_tools import register_da3_prob_forecast_tools
from da4_ml_feature_eval_tools import register_da4_ml_feature_eval_tools

mcp = MCPServer("data-analytics")
register_analytics_tools(mcp)
register_da2_stats_ml_tools(mcp)
register_da2_bi_pipeline_tools(mcp)
register_da3_prob_forecast_tools(mcp)
register_da4_ml_feature_eval_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")
