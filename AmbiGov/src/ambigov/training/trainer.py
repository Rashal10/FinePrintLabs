import os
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
        output_dir: str = "checkpoints",
    ):
        self.model = model
        self.config = config
        self.train_loader = train_loader
        self.val_loader = val_loader
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        
        self.state = TrainingState()
        
        self.optimizer = AdamW(
            model.parameters(),
            lr=config.training.learning_rate,
        )
        
        total_steps = len(train_loader) * config.training.epochs
        self.scheduler = get_linear_schedule_with_warmup(
            self.optimizer,
            num_warmup_steps=config.training.warmup_steps,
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
                print(f"Val Loss: {val_metrics['loss']:.4f}")
                
                if val_metrics["loss"] < self.state.best_loss:
                    self.state.best_loss = val_metrics["loss"]
                    self.save_checkpoint("best")
            
            self.save_checkpoint(f"epoch_{epoch + 1}")
        
        return {"final_loss": epoch_loss, "best_loss": self.state.best_loss}
    
    def _train_epoch(self) -> float:
        self.model.train()
        total_loss = 0
        
        cfg = self.config.training
        grad_accum = cfg.gradient_accumulation
        
        pbar = tqdm(self.train_loader, desc=f"Epoch {self.state.epoch + 1}")
        
        for step, batch in enumerate(pbar):
            input_ids = batch["input_ids"].to(self.device)
            attention_mask = batch["attention_mask"].to(self.device)
            labels = batch["labels"].to(self.device)
            
            outputs = self.model(
                input_ids=input_ids,
                attention_mask=attention_mask,
                labels=labels,
                source_texts=batch["source_text"],
                section_types=batch["section_type"],
            )
            
            loss = outputs["loss"] / grad_accum
            loss.backward()
            
            total_loss += outputs["loss"].item()
            
            if (step + 1) % grad_accum == 0:
                torch.nn.utils.clip_grad_norm_(self.model.parameters(), 1.0)
                self.optimizer.step()
                self.scheduler.step()
                self.optimizer.zero_grad()
                self.state.global_step += 1
            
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
                source_texts=batch["source_text"],
                section_types=batch["section_type"],
            )
            
            total_loss += outputs["loss"].item()
            
            generated = self.model.model.generate(
                input_ids, 
                max_length=self.config.model.max_length,
            )
            decoded = self.model.tokenizer.batch_decode(
                generated, skip_special_tokens=True
            )
            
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
