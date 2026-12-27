import math
import random
from pathlib import Path
from typing import Optional, Dict
from dataclasses import asdict, dataclass

import torch
from torch.utils.data import DataLoader
from torch.optim import AdamW
from transformers import get_linear_schedule_with_warmup
from tqdm import tqdm

from ..config import Config
from ..model import SimplificationModel
from .metrics import compute_metrics


def set_seed(seed: int):
    """Call before building the model and data loaders."""
    random.seed(seed)
    torch.manual_seed(seed)


@dataclass
class TrainingState:
    global_step: int = 0
    epoch: int = 0
    best_loss: float = float("inf")


class Trainer:
    def __init__(
        self,
        model: SimplificationModel,
        config: Config,
        train_loader: DataLoader,
        val_loader: Optional[DataLoader] = None,
        output_dir: Optional[str] = None,
    ):
        self.model = model
        self.config = config
        self.train_loader = train_loader
        self.val_loader = val_loader
        self.output_dir = Path(output_dir or config.output.checkpoint_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        
        self.state = TrainingState()
        
        self.optimizer = AdamW(
            model.parameters(),
            lr=config.training.learning_rate,
        )
        
        # The scheduler moves once per optimizer step, not once per batch.
        steps_per_epoch = math.ceil(len(train_loader) / config.training.gradient_accumulation)
        total_steps = steps_per_epoch * config.training.epochs
        self.scheduler = get_linear_schedule_with_warmup(
            self.optimizer,
            num_warmup_steps=int(total_steps * config.training.warmup_ratio),
            num_training_steps=total_steps,
        )
        
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model.to(self.device)
    
    def train(self) -> Dict:
        cfg = self.config.training
        
        for epoch in range(cfg.epochs):
            self.state.epoch = epoch
            epoch_loss = self._train_epoch()
            
            print(f"Epoch {epoch + 1}/{cfg.epochs} | Loss: {epoch_loss:.4f}")
            
            if self.val_loader:
                val_metrics = self.evaluate()
                print(" | ".join(f"{name}: {value:.4f}" for name, value in val_metrics.items()))
                
                if val_metrics["loss"] < self.state.best_loss:
                    self.state.best_loss = val_metrics["loss"]
                    self.save_checkpoint("best")
            
            self.save_checkpoint(f"epoch_{epoch + 1}")
        
        return {"final_loss": epoch_loss, "best_loss": self.state.best_loss}
    
    def _train_epoch(self) -> float:
        self.model.train()
        total_loss = 0
        
        grad_accum = self.config.training.gradient_accumulation
        save_every = self.config.output.save_every
        n_batches = len(self.train_loader)
        
        pbar = tqdm(self.train_loader, desc=f"Epoch {self.state.epoch + 1}")
        
        for step, batch in enumerate(pbar):
            input_ids = batch["input_ids"].to(self.device)
            attention_mask = batch["attention_mask"].to(self.device)
            labels = batch["labels"].to(self.device)
            
            outputs = self.model(
                input_ids=input_ids,
                attention_mask=attention_mask,
                labels=labels,
                section_types=batch["section_type"],
            )
            
            # The last group of batches may be smaller than the others.
            group_start = step - step % grad_accum
            loss = outputs["loss"] / min(grad_accum, n_batches - group_start)
            loss.backward()
            
            total_loss += outputs["loss"].item()
            
            if (step + 1) % grad_accum == 0 or step + 1 == n_batches:
                torch.nn.utils.clip_grad_norm_(self.model.parameters(), 1.0)
                self.optimizer.step()
                self.scheduler.step()
                self.optimizer.zero_grad()
                self.state.global_step += 1
                if save_every and self.state.global_step % save_every == 0:
                    self.save_checkpoint(f"step_{self.state.global_step}")
            
            pbar.set_postfix({"loss": outputs["loss"].item()})
        
        return total_loss / len(self.train_loader)
    
    @torch.no_grad()
    def evaluate(self) -> Dict:
        self.model.eval()
        
        total_loss = 0
        all_sources = []
        all_outputs = []
        
        for batch in tqdm(self.val_loader, desc="Evaluating"):
            input_ids = batch["input_ids"].to(self.device)
            attention_mask = batch["attention_mask"].to(self.device)
            labels = batch["labels"].to(self.device)
            
            outputs = self.model(
                input_ids=input_ids,
                attention_mask=attention_mask,
                labels=labels,
                section_types=batch["section_type"],
            )
            
            total_loss += outputs["loss"].item()
            decoded = self.model.generate(input_ids, attention_mask)
            
            all_sources.extend(batch["source_text"])
            all_outputs.extend(decoded)
        
        loss = total_loss / len(self.val_loader)
        metrics = compute_metrics(all_sources, all_outputs)
        metrics["loss"] = loss
        
        return metrics
    
    def save_checkpoint(self, name: str):
        path = self.output_dir / f"{name}.pt"
        
        torch.save({
            "model_state": self.model.state_dict(),
            "optimizer_state": self.optimizer.state_dict(),
            "scheduler_state": self.scheduler.state_dict(),
            "training_state": asdict(self.state),
            "config": asdict(self.config),
        }, path)
        
        print(f"Saved checkpoint: {path}")
    
    def load_checkpoint(self, path: str):
        checkpoint = torch.load(path, map_location=self.device, weights_only=True)
        
        self.model.load_state_dict(checkpoint["model_state"])
        self.optimizer.load_state_dict(checkpoint["optimizer_state"])
        self.scheduler.load_state_dict(checkpoint["scheduler_state"])
        self.state = TrainingState(**checkpoint["training_state"])
        
        print(f"Loaded checkpoint: {path}")
