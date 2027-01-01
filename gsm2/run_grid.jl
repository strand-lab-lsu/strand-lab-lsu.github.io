# Runs GSM2_Julia (unmodified source) over a grid of beams, doses and spheroid radii.
# Same steps and parameters as example/spheroid.jl; plotting files are not loaded.
using InlineStrings, Base.Threads, CSV, DataFrames, Distributions, Random, Statistics, StatsBase, Printf, ProgressMeter, ProgressBars, DelimitedFiles
const REPO = ARGS[1]; const OUT = ARGS[2]; const MODE = ARGS[3]
for f in ["structures","general","radiation","GSM2","biology","oxygen","env","dose_computation","AT_computation","abm"]
    include(joinpath(REPO,"src","utilities_$f.jl"))
end
let t=read(joinpath(REPO,"src","utilities_plot.jl"),String), i=findfirst("function create_snapshot",t)
    include_string(Main, t[first(i):first(findfirst("\nend", t[first(i):end]))+first(i)+2])
end
sp = load_stopping_power()
const RD, RN = 0.8, 7.2
gsm2_cycle = [GSM2(2.7805,0.01287,0.04030,RD,RN), GSM2(5.8401,0.00589,0.05794,RD,RN),
              GSM2(1.7720,0.02431,5.705e-5,RD,RN), GSM2(2.5657,0.01481,0.01266,RD,RN)]
setup_GSM2!(gsm2_cycle[4].r, gsm2_cycle[4].a, gsm2_cycle[4].b, RD, RN)
const R_CELL=15.0; const T_END=100.0
const BEAMS = [("1H",100.0),("1H",10.0),("4He",20.0),("12C",80.0),("12C",20.0)]
const RADII = MODE=="test" ? [150.0] : [150.0,210.0,270.0]
const DOSES = MODE=="test" ? [2.0] : [1.0,2.0,3.0,4.0,6.0]
const REPS  = MODE=="test" ? 2 : 6
const SNAPS = [0,12,24,48,72,96]
G(n::Symbol) = Base.invokelatest(getfield, Main, n)
quiet(f) = redirect_stdout(f, devnull)
set_fate_model!(:delayed)
code = Dict("G0"=>1,"G1"=>2,"S"=>3,"G2"=>4,"M"=>4)
zmid = Ref(0.0); zc = Ref(Float64[])
cells = open(joinpath(OUT,"cells_$MODE.csv"),"w"); println(cells,"radius,beam,dose,time,site,state")
curve = open(joinpath(OUT,"curves_$MODE.csv"),"w"); println(curve,"radius,beam,dose,rep,time,n")
surv  = open(joinpath(OUT,"survival_$MODE.csv"),"w"); println(surv,"radius,beam,dose,rep,n0,sp_mean,sf_clono,dose_mean,dose_sd,zero_dose,x_mean,y_mean")
dosef = open(joinpath(OUT,"celldose_$MODE.csv"),"w"); println(dosef,"radius,beam,dose,celldose")
meta  = open(joinpath(OUT,"beams_$MODE.csv"),"w"); println(meta,"beam,particle,energy,LET")
at_time(ts,t,n0) = (k=searchsortedlast(ts.time,t); k==0 ? n0 : Int(ts.total_cells[k]))

function run_abm(df, ib, D, R, rep, n0)
    ts, sn = quiet(() -> run_simulation_abm!(df; nat_apo=1e-10, terminal_time=T_END, snapshot_times=rep==1 ? SNAPS : Int[],
                          verbose=false, return_dataframes=false, update_input=false))
    for t in 0:2:96; println(curve,"$R,$ib,$D,$rep,$t,$(at_time(ts,t,n0))"); end
    rep==1 || return
    for t in SNAPS
        haskey(sn,t) || (println("missing snapshot $t"); continue)
        s = sn[t]
        for i in eachindex(s.is_cell)
            s.is_cell[i]==1 || continue
            abs(zc[][s.indices[i]] - zmid[]) <= 7.5 || continue
            st = isfinite(s.death_time[i]) ? 5 : code[String(s.cell_cycle[i])]
            println(cells,"$R,$ib,$D,$t,$(s.indices[i]),$st")
        end
    end
end

for R in RADII
    X = R+180.0; Xv = 700.0; Random.seed!(1)
    quiet() do
        setup_IonIrrad!(1.0, 100.0, "1H"; type_AT="KC")
        ns = Int(floor(2X/Xv)); nc = 2*Int(floor(X/(2R_CELL)))
        setup_cell_lattice!("circle",X,R_CELL,ns,nc; ParIrr="false",track_seg=true,full_cycle=true)
        @eval Main begin tumor_radius=$R; X_voxel=$Xv; X_box=$X end
        Base.invokelatest(setup_cell_population!,"circle",X,R_CELL,ns,nc,gsm2_cycle[4]; ParIrr="false")
        Base.invokelatest(setup_irrad_conditions!,G(:ion),G(:irrad),"KC",G(:cell_df),true)
        Base.invokelatest(set_oxygen_diffusion!,G(:cell_df); density=:mean)
    end
    pr = deepcopy(G(:cell_df)); al = findall(==(1),pr.is_cell); n0=length(al)
    zv = zeros(maximum(pr.index)); for i in 1:nrow(pr); zv[pr.index[i]] = Float64(pr.z[i]); end; zc[] = zv
    zmid[] = median(Float64.(pr.z[al]))
    CSV.write(joinpath(OUT,"lattice_$(MODE)_$(Int(R)).csv"), DataFrame(site=pr.index,x=pr.x,y=pr.y,z=pr.z,O=pr.O,cell=pr.is_cell))
    println("R=$R cells=$n0 sites=$(nrow(pr)) O2 $(round(minimum(pr.O[al]),digits=2))-$(round(maximum(pr.O[al]),digits=2))"); flush(stdout)
    for rep in 1:REPS; Random.seed!(100+rep); run_abm(deepcopy(pr),0,0.0,R,rep,n0); end
    for (ib,(p,E)) in enumerate(BEAMS), D in DOSES
        t0=time(); df=deepcopy(pr)
        quiet() do
            setup_IonIrrad!(D,E,p; type_AT="KC")
            Rb,_,_ = Base.invokelatest(calculate_beam_properties,"full","circle",X,Xv,R)
            Base.invokelatest(setup_irrad_conditions!,G(:ion),G(:irrad),"KC",G(:cell_df),true)
            Np = round(Int, D/(1.602e-9*G(:LET))*pi*Rb^2*1e-8)
            Base.invokelatest(MC_dose_CPU!,G(:ion),Np,Rb,G(:irrad_cond),df,G(:df_center_x),G(:df_center_y),deepcopy(G(:at)),gsm2_cycle,"KC",true; seed=1234)
        end
        R==RADII[1] && D==DOSES[1] && println(meta,"$ib,$p,$E,$(G(:LET))")
        cd_=df.dose_cell[al]; for v in cd_; println(dosef,"$R,$ib,$D,$(round(v,digits=4))"); end
        for rep in 1:REPS
            Random.seed!(1000*ib+round(Int,10D)*50+rep); d=deepcopy(df)
            quiet() do
                Base.invokelatest(MC_loop_damage!,G(:ion),d,G(:irrad_cond),gsm2_cycle; show_progress=false)
            end
            spv=[(ph=d.cell_cycle[i]; g=ph in ("G1","G0") ? gsm2_cycle[1] : ph=="S" ? gsm2_cycle[2] : gsm2_cycle[3]; domain_GSM2(d.dam_X_dom[i],d.dam_Y_dom[i],g)) for i in al]
            quiet(() -> compute_times_domain!(d,gsm2_cycle; nat_apo=1e-10,terminal_time=Inf,summary=false))
            sf=count(i->!isfinite(d.death_time[i]),al)/n0
            println(surv,"$R,$ib,$D,$rep,$n0,$(mean(spv)),$sf,$(mean(cd_)),$(std(cd_)),$(count(==(0.0),cd_)),$(mean(d.dam_X_total[al])),$(mean(d.dam_Y_total[al]))")
            run_abm(d,ib,D,R,rep,n0)
        end
        println(@sprintf("  %s %.0f MeV/u LET %.2f  %.0f Gy  mean dose %.2f  %.1f s",p,E,G(:LET),D,mean(cd_),time()-t0)); flush(stdout)
    end
end
foreach(close,(cells,curve,surv,dosef,meta))
