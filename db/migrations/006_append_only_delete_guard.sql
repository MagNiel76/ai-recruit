-- 允许受控清理测试数据：财务流水与审计日志默认禁止更新/删除；
-- 仅在显式设置 app.allow_financial_delete=on 的事务内允许删除。
-- 业务代码没有删除流水/审计日志的路径；该开关仅供受控测试清理与合规删除流程使用。
CREATE OR REPLACE FUNCTION ai_recruit_prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE'
     AND current_setting('app.allow_financial_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'append-only table: % cannot be updated or deleted', TG_TABLE_NAME;
END;
$$;
