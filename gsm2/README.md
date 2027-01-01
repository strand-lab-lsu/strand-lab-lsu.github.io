# GSM² explorer

`index.html` is an interactive page that shows what GSM2_Julia predicts for a grid of
beams, doses and spheroid sizes. The page runs no simulation: it reads `gsm2_results.json`.

How the data was made:

1. `run_grid.jl` loads the unmodified source of
   [GSM2_Julia](https://github.com/francescogcordoni/GSM2_Julia) and runs the same steps as
   its own `example/spheroid.jl`, over 5 beams × 5 doses × 3 spheroid radii, 6 repeats each.
   `julia --threads auto run_grid.jl /path/to/GSM2_Julia ./out full`
2. `pack.py` turns the CSVs it writes into `gsm2_results.json`.

`index.qmd` is the Quarto source of the page, for rebuilding it with `quarto render`.
