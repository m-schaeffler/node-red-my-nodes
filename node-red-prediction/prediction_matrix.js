module.exports = function(RED) {

    function PredictionMatrixNode(config) {
        RED.nodes.createNode(this,config);
        var node = this;
        this.hourParts      = Number( config.hourParts ?? 2 );
        this.valueDefault   = Number( config.valueDefault ?? 90 );
        this.valueTrigger   = Number( config.valueTrigger ?? 40 );
        this.valueThreshold = Number( config.valueThreshold ?? 120 );
        this.dayFactor      = Number( config.dayFactor ?? 0.98 );
        this.contextStore   = config.contextStore ?? "none";
        resetData();
        node.status( "" );
        if( node.contextStore !== "none" )
        {
            node.context.get( "data", node.contextStore, function(err,value)
            {
                if( err )
                {
                    node.error( err );
                }
                else
                {
                    //console.log( "context read", value );
                    if( value !== undefined )
                    {
                        node.data = value;
                    }
                }
            } );
        }
        setTimeout( function() { node.receive({ topic: "init" }); }, 250 );

        function resetData()
        {
            node.data = { mode:null, matrices:{} };
        }

        node.on('input', function(msg,send,done) {
            console.log(msg);
            if( typeof msg.payload == "string" )
            {
                node.data.mode = msg.payload;
            }
            if( node.data.mode )
            {
                const now  = Temporal.Now.zonedDateTimeISO();
                const day  = now.dayOfWeek - 1;
                const time = Math.floor( node.hourParts * ( now.hour + now.minute / 60 ) );
                console.log( " now", day, time );

                let matrix = node.data.matrices[node.data.mode];
                if( matrix === undefined )
                {
                    matrix = Array(
                        Array(48).fill( node.valueDefault ),
                        Array(48).fill( node.valueDefault ),
                        Array(48).fill( node.valueDefault ),
                        Array(48).fill( node.valueDefault ),
                        Array(48).fill( node.valueDefault ),
                        Array(48).fill( node.valueDefault ),
                        Array(48).fill( node.valueDefault )
                    );
                    node.data.matrices[node.data.mode] = matrix;
                }

                let color = "gray";
                switch( msg.topic )
                {
                    case "init":
                        break;
                    case "reset":
                        resetData();
                        break;
                    case "cyclic":
                        if( matrix[day][time] > node.valueThreshold )
                        {
                            color = "green";
                            send( { topic:mode, payload:true } );
                        }
                        //context.set( "blocked", Boolean( output ) );
                        break;
                    case "newDay":
                        for( const t in matrix[day] )
                        {
                            matrix[day][t] = Math.floor( matrix[day][t] * node.dayFactor );
                        }
                        break;
                    case "trigger":
                        //if( ! context.get( "blocked" ) )
                        {
                            matrix[day][time] = Math.min( matrix[day][time] + node.valueTrigger, 255 );
                        }
                        break;
                    case "state":
                        if( ! msg.payload )
                        {
                            //context.set( "blocked", false );
                        }
                        break;
                    default:
                        node.error( "unknown command: "+msg.topic );
                }

                if( node.contextStore != "none" )
                {
                    node.context.set( "data", node.data, node.contextStore );
                }
                node.status({ fill: color, shape: "dot", text: matrix[day][time] });
            }
            else
            {
                node.status({ fill: "red", shape: "dot", text: "no mode" });
            }
            done();
        });
    }

    RED.nodes.registerType( "predictionMatrix", PredictionMatrixNode );
}
