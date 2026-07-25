"""AST-based dynamic policy evaluator.

Allows executing dynamic boolean expressions from the `expression_rule` field
of a Policy, mapping attributes like `risk_score` and `user.department` safely
without allowing arbitrary code execution.
"""
from __future__ import annotations

import ast
import operator
from typing import Any

class EvaluatorError(Exception):
    pass

class SafeEvaluator(ast.NodeVisitor):
    def __init__(self, context: dict[str, Any]):
        self.context = context
        
        # Supported operators
        self.ops = {
            ast.Eq: operator.eq,
            ast.NotEq: operator.ne,
            ast.Lt: operator.lt,
            ast.LtE: operator.le,
            ast.Gt: operator.gt,
            ast.GtE: operator.ge,
            ast.In: lambda a, b: a in b,
            ast.NotIn: lambda a, b: a not in b,
            ast.And: operator.and_,
            ast.Or: operator.or_,
            ast.Not: operator.not_,
        }

    def evaluate(self, expr: str) -> bool:
        try:
            tree = ast.parse(expr, mode='eval')
            result = self.visit(tree.body)
            return bool(result)
        except Exception as e:
            raise EvaluatorError(f"Failed to evaluate expression: {e}") from e

    def visit_Name(self, node: ast.Name) -> Any:
        if node.id in self.context:
            return self.context[node.id]
        # Check if it's a known top-level entity like 'user' or 'finding_types'
        raise EvaluatorError(f"Unknown variable: {node.id}")

    def visit_Attribute(self, node: ast.Attribute) -> Any:
        value = self.visit(node.value)
        if isinstance(value, dict) and node.attr in value:
            return value[node.attr]
        if hasattr(value, node.attr):
            return getattr(value, node.attr)
        raise EvaluatorError(f"Unknown attribute: {node.attr}")

    def visit_Constant(self, node: ast.Constant) -> Any:
        return node.value

    def visit_List(self, node: ast.List) -> Any:
        return [self.visit(elt) for elt in node.elts]

    def visit_Tuple(self, node: ast.Tuple) -> Any:
        return tuple(self.visit(elt) for elt in node.elts)

    def visit_Set(self, node: ast.Set) -> Any:
        return {self.visit(elt) for elt in node.elts}

    def visit_Compare(self, node: ast.Compare) -> Any:
        left = self.visit(node.left)
        for op, comparator in zip(node.ops, node.comparators):
            right = self.visit(comparator)
            if type(op) not in self.ops:
                raise EvaluatorError(f"Unsupported operator: {type(op).__name__}")
            func = self.ops[type(op)]
            if not func(left, right):
                return False
            left = right
        return True

    def visit_BoolOp(self, node: ast.BoolOp) -> Any:
        if isinstance(node.op, ast.And):
            for value in node.values:
                if not self.visit(value):
                    return False
            return True
        elif isinstance(node.op, ast.Or):
            for value in node.values:
                if self.visit(value):
                    return True
            return False
        raise EvaluatorError(f"Unsupported boolean operator: {type(node.op).__name__}")

    def visit_UnaryOp(self, node: ast.UnaryOp) -> Any:
        if isinstance(node.op, ast.Not):
            return not self.visit(node.operand)
        raise EvaluatorError(f"Unsupported unary operator: {type(node.op).__name__}")

    def generic_visit(self, node: ast.AST) -> Any:
        raise EvaluatorError(f"Unsupported AST node type: {type(node).__name__}")

def evaluate_policy(expression: str, context: dict[str, Any]) -> bool:
    """Evaluate a dynamic policy expression securely."""
    if not expression or not expression.strip():
        return False
    evaluator = SafeEvaluator(context)
    return evaluator.evaluate(expression)
