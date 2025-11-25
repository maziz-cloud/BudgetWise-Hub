import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Plus, Target, Trash2, Edit, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Budget {
  id: string;
  amount: number;
  period: string;
  start_date: string;
  end_date: string | null;
  category_id: string;
  categories: { name: string; color: string } | null;
  spent?: number;
}

interface Category {
  id: string;
  name: string;
  type: string;
  color: string;
}

const Budgets = () => {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [formData, setFormData] = useState({
    category_id: "",
    amount: "",
    period: "monthly",
  });
  const { toast } = useToast();

  useEffect(() => {
    fetchBudgets();
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("categories")
      .select("*")
      .eq("user_id", user.id)
      .eq("type", "expense")
      .order("name");

    if (data) setCategories(data);
  };

  const fetchBudgets = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: budgetsData } = await supabase
      .from("budgets")
      .select("*, categories(name, color)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (budgetsData) {
      const budgetsWithSpent = await Promise.all(
        budgetsData.map(async (budget) => {
          const { data: transactions } = await supabase
            .from("transactions")
            .select("amount")
            .eq("category_id", budget.category_id)
            .eq("type", "expense")
            .gte("date", budget.start_date)
            .lte("date", budget.end_date || new Date().toISOString());

          const spent = transactions?.reduce((sum, t) => sum + Number(t.amount), 0) || 0;
          return { ...budget, spent };
        })
      );
      setBudgets(budgetsWithSpent);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const startDate = new Date();
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 1);

    if (editingBudget) {
      const { error } = await supabase
        .from("budgets")
        .update({
          category_id: formData.category_id,
          amount: Number(formData.amount),
          period: formData.period,
        })
        .eq("id", editingBudget.id);

      if (error) {
        toast({ title: "Error updating budget", variant: "destructive" });
      } else {
        toast({ title: "Budget updated successfully" });
        fetchBudgets();
        setIsOpen(false);
        resetForm();
      }
    } else {
      const { error } = await supabase.from("budgets").insert({
        user_id: user.id,
        category_id: formData.category_id,
        amount: Number(formData.amount),
        period: formData.period,
        start_date: startDate.toISOString().split("T")[0],
        end_date: endDate.toISOString().split("T")[0],
      });

      if (error) {
        toast({ title: "Error creating budget", variant: "destructive" });
      } else {
        toast({ title: "Budget created successfully" });
        fetchBudgets();
        setIsOpen(false);
        resetForm();
      }
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("budgets").delete().eq("id", id);
    if (error) {
      toast({ title: "Error deleting budget", variant: "destructive" });
    } else {
      toast({ title: "Budget deleted successfully" });
      fetchBudgets();
    }
  };

  const resetForm = () => {
    setFormData({ category_id: "", amount: "", period: "monthly" });
    setEditingBudget(null);
  };

  const openEditDialog = (budget: Budget) => {
    setEditingBudget(budget);
    setFormData({
      category_id: budget.category_id,
      amount: budget.amount.toString(),
      period: budget.period,
    });
    setIsOpen(true);
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(amount);
  };

  const getProgressColor = (percentage: number) => {
    if (percentage >= 100) return "text-destructive";
    if (percentage >= 80) return "text-warning";
    return "text-success";
  };

  const getProgressVariant = (percentage: number) => {
    if (percentage >= 100) return "bg-destructive";
    if (percentage >= 80) return "bg-warning";
    return "bg-success";
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Budgets</h1>
          <p className="text-muted-foreground">Track your spending limits per category</p>
        </div>
        <Dialog open={isOpen} onOpenChange={(open) => { setIsOpen(open); if (!open) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              Add Budget
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingBudget ? "Edit Budget" : "Create New Budget"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="category">Category</Label>
                <Select value={formData.category_id} onValueChange={(value) => setFormData({ ...formData, category_id: value })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="amount">Budget Amount</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  placeholder="500.00"
                  required
                />
              </div>
              <div>
                <Label htmlFor="period">Period</Label>
                <Select value={formData.period} onValueChange={(value) => setFormData({ ...formData, period: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full">
                {editingBudget ? "Update Budget" : "Create Budget"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {budgets.map((budget) => {
          const percentage = ((budget.spent || 0) / budget.amount) * 100;
          const isOverBudget = percentage >= 100;
          const isNearLimit = percentage >= 80 && percentage < 100;

          return (
            <Card key={budget.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-primary/10 p-2 text-primary">
                      <Target className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{budget.categories?.name}</CardTitle>
                      <p className="text-sm text-muted-foreground capitalize">{budget.period}</p>
                    </div>
                  </div>
                  {(isOverBudget || isNearLimit) && (
                    <AlertTriangle className={`h-5 w-5 ${isOverBudget ? "text-destructive" : "text-warning"}`} />
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Spent</span>
                    <span className={`font-semibold ${getProgressColor(percentage)}`}>
                      {formatCurrency(budget.spent || 0)}
                    </span>
                  </div>
                  <Progress value={Math.min(percentage, 100)} className="h-2">
                    <div className={`h-full ${getProgressVariant(percentage)} transition-all`} />
                  </Progress>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Budget</span>
                    <span className="font-medium">{formatCurrency(budget.amount)}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-2 border-t">
                  <div>
                    <p className={`text-lg font-bold ${getProgressColor(percentage)}`}>
                      {percentage.toFixed(0)}%
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatCurrency(Math.max(0, budget.amount - (budget.spent || 0)))} left
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEditDialog(budget)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => handleDelete(budget.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {budgets.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Target className="mb-4 h-12 w-12 text-muted-foreground" />
            <h3 className="mb-2 text-lg font-semibold">No budgets yet</h3>
            <p className="mb-4 text-sm text-muted-foreground">
              Create your first budget to start tracking spending limits
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Budgets;
